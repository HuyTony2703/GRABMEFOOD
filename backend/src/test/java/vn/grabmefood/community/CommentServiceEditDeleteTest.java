package vn.grabmefood.community;

import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.junit.jupiter.api.*;
import static org.junit.jupiter.api.Assertions.*;
import vn.grabmefood.collection.SupabaseCaller;
import vn.grabmefood.collection.UserDataApi;

class CommentServiceEditDeleteTest {
    private HttpServer upstream;
    private CommentService service;
    private final List<String> writes = new ArrayList<>();
    private volatile String commentAuthor = USER.toString();
    private volatile boolean admin;
    private volatile boolean patchEmpty;
    private static final UUID USER = UUID.fromString("00000000-0000-0000-0000-000000000001");
    private static final UUID OTHER = UUID.fromString("00000000-0000-0000-0000-000000000002");
    private static final UUID COMMENT = UUID.fromString("00000000-0000-0000-0000-000000000006");
    private static final UUID TARGET = UUID.fromString("00000000-0000-0000-0000-000000000003");

    @BeforeEach void start() throws Exception {
        upstream = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        upstream.createContext("/", exchange -> {
            String path = exchange.getRequestURI().getPath();
            String query = exchange.getRequestURI().getQuery();
            String fullPath = query != null ? path + "?" + query : path;
            String method = exchange.getRequestMethod();
            String response = "[]";
            if (path.equals("/auth/v1/user")) response = "{\"id\":\"" + USER + "\"}";
            else if (path.equals("/rest/v1/rpc/is_active")) response = "true";
            else if (path.equals("/rest/v1/rpc/is_admin")) response = Boolean.toString(admin);
            else if (path.equals("/rest/v1/restaurants")) response = "[{\"id\":\"" + TARGET + "\"}]";
            else if (path.startsWith("/rest/v1/comments") && method.equals("GET")) {
                response = "[{\"id\":\"" + COMMENT + "\",\"author_id\":\"" + commentAuthor + "\",\"target_kind\":\"restaurant\",\"target_id\":\"" + TARGET + "\",\"parent_id\":null,\"body\":\"Original\"}]";
            } else if (path.startsWith("/rest/v1/comments") && (method.equals("PATCH") || method.equals("DELETE"))) {
                String body = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
                writes.add(method + " " + fullPath + " " + body);
                if(method.equals("DELETE")) {
                    assertEquals("return=representation",exchange.getRequestHeaders().getFirst("Prefer"));
                    response = "[{\"id\":\""+COMMENT+"\"}]";
                } else response = patchEmpty ? "[]" : "[{\"id\":\"" + COMMENT + "\"}]";
            }
            byte[] bytes = response.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, bytes.length);
            exchange.getResponseBody().write(bytes);
            exchange.close();
        });
        upstream.start();
        String url = "http://127.0.0.1:" + upstream.getAddress().getPort();
        service = new CommentService(new SupabaseCaller(url, "test-public"), new UserDataApi(url, "test-public"));
    }

    @AfterEach void stop() { upstream.stop(0); }

    @Test void updatesOwnCommentBody() {
        service.update("Bearer test-token", COMMENT, "  Updated body  ");
        assertEquals(1, writes.size());
        String firstWrite = writes.getFirst();
        assertTrue(firstWrite.contains("PATCH"), "Write was: " + firstWrite);
        assertTrue(firstWrite.contains(COMMENT.toString()), "Write was: " + firstWrite);
        assertTrue(firstWrite.contains("\"body\":\"Updated body\""), "Write was: " + firstWrite);
    }

    @Test void rejectsBlankOrOverlongUpdateBody() {
        assertThrows(IllegalArgumentException.class,
            () -> service.update("Bearer test-token", COMMENT, " "));
        assertThrows(IllegalArgumentException.class,
            () -> service.update("Bearer test-token", COMMENT, "a".repeat(2001)));
        assertTrue(writes.isEmpty());
    }

    @Test void emptyPatchAfterReadCannotReportSuccessfulUpdate() {
        patchEmpty = true;
        assertThrows(CommentService.CommentNotFound.class,
            () -> service.update("Bearer test-token", COMMENT, "Updated body"));
        assertEquals(1, writes.size());
        assertTrue(writes.getFirst().contains("PATCH"));
    }

    @Test void deletesOwnComment() {
        service.delete("Bearer test-token", COMMENT);
        assertEquals(1, writes.size());
        String firstWrite = writes.getFirst();
        assertTrue(firstWrite.contains("DELETE"), "Write was: " + firstWrite);
        assertTrue(firstWrite.contains(COMMENT.toString()), "Write was: " + firstWrite);
    }

    @Test void adminDeletesAnotherAuthorsComment() {
        commentAuthor = OTHER.toString();
        admin = true;
        service.delete("Bearer test-token", COMMENT);
        assertEquals(1, writes.size());
        assertTrue(writes.getFirst().contains("DELETE"), "Write was: " + writes.getFirst());
    }

    @Test void nonAdminCannotDeleteAnotherAuthorsComment() {
        commentAuthor = OTHER.toString();
        assertThrows(CommentService.AccessDenied.class,
            () -> service.delete("Bearer test-token", COMMENT));
        assertTrue(writes.isEmpty());
    }

    @Test void nonAdminCannotEditAnotherAuthorsComment() {
        commentAuthor = OTHER.toString();
        assertThrows(CommentService.AccessDenied.class,
            () -> service.update("Bearer test-token", COMMENT, "Hijack"));
        assertTrue(writes.isEmpty());
    }
}
