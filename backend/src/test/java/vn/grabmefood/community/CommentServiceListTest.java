package vn.grabmefood.community;

import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.junit.jupiter.api.*;
import static org.junit.jupiter.api.Assertions.*;
import vn.grabmefood.collection.SupabaseCaller;
import vn.grabmefood.collection.UserDataApi;

class CommentServiceListTest {
    private HttpServer upstream;
    private CommentService service;
    private static final UUID USER = UUID.fromString("00000000-0000-0000-0000-000000000001");
    private static final UUID TARGET = UUID.fromString("00000000-0000-0000-0000-000000000003");

    @BeforeEach void start() throws Exception {
        upstream = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        upstream.createContext("/", exchange -> {
            String path = exchange.getRequestURI().getPath();
            String method = exchange.getRequestMethod();
            String response = "[]";
            if (path.equals("/auth/v1/user")) response = "{\"id\":\"" + USER + "\"}";
            else if (path.equals("/rest/v1/rpc/is_active")) response = "true";
            else if (path.equals("/rest/v1/restaurants")) response = "[{\"id\":\"" + TARGET + "\"}]";
            else if (path.startsWith("/rest/v1/comments") && method.equals("GET")) {
                response = "[{\"id\":\"" + UUID.randomUUID() + "\",\"author_id\":\"" + USER + "\",\"target_kind\":\"restaurant\",\"target_id\":\"" + TARGET + "\",\"parent_id\":null,\"body\":\"Comment 1\",\"created_at\":\"2026-11-28T00:00:00Z\"},{\"id\":\"" + UUID.randomUUID() + "\",\"author_id\":\"" + USER + "\",\"target_kind\":\"restaurant\",\"target_id\":\"" + TARGET + "\",\"parent_id\":null,\"body\":\"Comment 2\",\"created_at\":\"2026-11-28T00:00:01Z\"}]";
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

    @Test void listsCommentsForPublicTarget() {
        List<Map<String, Object>> comments = service.list("Bearer test-token", "restaurant", TARGET);
        assertEquals(2, comments.size());
        assertTrue(comments.get(0).containsKey("body"));
        assertTrue(comments.get(1).containsKey("body"));
    }

    @Test void rejectsInvalidKind() {
        assertThrows(IllegalArgumentException.class,
            () -> service.list("Bearer test-token", "invalid", TARGET));
    }
}