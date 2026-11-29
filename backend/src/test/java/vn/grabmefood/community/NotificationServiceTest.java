package vn.grabmefood.community;

import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.junit.jupiter.api.*;
import static org.junit.jupiter.api.Assertions.*;
import vn.grabmefood.collection.SupabaseCaller;
import vn.grabmefood.collection.UserDataApi;

class NotificationServiceTest {
    private HttpServer upstream;
    private NotificationService service;
    private final List<String> writes = new ArrayList<>();
    private volatile boolean admin;
    private volatile String targetKind;
    private volatile boolean restaurantVisible = true;
    private static final UUID USER = UUID.fromString("00000000-0000-0000-0000-000000000001");
    private static final UUID OTHER = UUID.fromString("00000000-0000-0000-0000-000000000002");
    private static final UUID NOTICE = UUID.fromString("00000000-0000-0000-0000-000000000007");
    private static final UUID RESTAURANT = UUID.fromString("00000000-0000-0000-0000-000000000008");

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
            else if (path.startsWith("/rest/v1/rpc/admin_send")) {
                String body = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
                writes.add(method + " " + fullPath + " " + body);
                response = "2";
            } else if (path.equals("/rest/v1/notifications") && method.equals("GET")) {
                String target = targetKind == null ? ""
                    : ",\"target_kind\":\"" + targetKind + "\",\"target_id\":\"" + RESTAURANT + "\"";
                response = "[{\"id\":\"" + NOTICE + "\",\"kind\":\"comment_reply\",\"message_vi\":\"Có trả lời\",\"message_en\":\"Reply\",\"read_at\":null,\"created_at\":\"2026-11-28T00:00:00Z\"" + target + "}]";
            } else if (path.equals("/rest/v1/restaurants") && method.equals("GET")) {
                response = restaurantVisible ? "[{\"id\":\"" + RESTAURANT + "\"}]" : "[]";
            } else if (path.equals("/rest/v1/notifications") && method.equals("PATCH")) {
                String body = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
                writes.add(method + " " + fullPath + " " + body);
                response = "[{\"id\":\"" + NOTICE + "\"}]";
            }
            byte[] bytes = response.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, bytes.length);
            exchange.getResponseBody().write(bytes);
            exchange.close();
        });
        upstream.start();
        String url = "http://127.0.0.1:" + upstream.getAddress().getPort();
        service = new NotificationService(new SupabaseCaller(url, "test-public"), new UserDataApi(url, "test-public"));
    }

    @AfterEach void stop() { upstream.stop(0); }

    @Test void listsOwnNewestFirst() {
        List<Map<String, Object>> result = service.list("Bearer test-token");
        assertEquals(1, result.size());
        assertTrue(writes.isEmpty());
    }

    @Test void resolvesAvailableTargetPath() {
        targetKind = "restaurant";
        List<Map<String, Object>> result = service.list("Bearer test-token");
        assertEquals("/quan/" + RESTAURANT, result.getFirst().get("target_path"));
    }

    @Test void hiddenOrDeletedTargetHasNoPath() {
        targetKind = "restaurant";
        restaurantVisible = false;
        List<Map<String, Object>> result = service.list("Bearer test-token");
        assertNull(result.getFirst().get("target_path"));
    }

    @Test void marksOneReadWithinOwnedRow() {
        service.markRead("Bearer test-token", NOTICE);
        assertEquals(1, writes.size());
        String write = writes.getFirst();
        assertTrue(write.contains("PATCH"), write);
        assertTrue(write.contains("id=eq." + NOTICE), write);
        assertTrue(write.contains("recipient_id=eq." + USER), write);
        assertTrue(write.contains("read_at"), write);
    }

    @Test void marksAllUnreadReadWithinOwnedRows() {
        service.markAllRead("Bearer test-token");
        assertEquals(1, writes.size());
        String write = writes.getFirst();
        assertTrue(write.contains("PATCH"), write);
        assertTrue(write.contains("read_at=is.null"), write);
        assertTrue(write.contains("recipient_id=eq." + USER), write);
    }

    @Test void rejectsBlankOrOverlongMessage() {
        admin = true;
        assertThrows(IllegalArgumentException.class,
            () -> service.adminSend("Bearer test-token", OTHER, " ", "Hello"));
        assertThrows(IllegalArgumentException.class,
            () -> service.adminSend("Bearer test-token", OTHER, "a".repeat(501), "Hello"));
        assertThrows(IllegalArgumentException.class,
            () -> service.adminBroadcast("Bearer test-token", "Hello", " "));
        assertTrue(writes.isEmpty());
    }

    @Test void nonAdminCannotSendToUser() {
        assertThrows(NotificationService.AdminRequired.class,
            () -> service.adminSend("Bearer test-token", OTHER, "Thông báo", "Notice"));
        assertTrue(writes.isEmpty());
    }

    @Test void nonAdminCannotBroadcast() {
        assertThrows(NotificationService.AdminRequired.class,
            () -> service.adminBroadcast("Bearer test-token", "Thông báo", "Notice"));
        assertTrue(writes.isEmpty());
    }

    @Test void adminSendsToChosenUser() {
        admin = true;
        Object count = service.adminSend("Bearer test-token", OTHER, " Thông báo ", " Notice ");
        assertEquals(1, writes.size());
        String write = writes.getFirst();
        assertTrue(write.contains("/rest/v1/rpc/admin_send_notification"), write);
        assertTrue(write.contains("\"p_recipient_user\":\"" + OTHER + "\""), write);
        assertTrue(write.contains("\"p_message_vi\":\"Thông báo\""), write);
        assertTrue(write.contains("\"p_message_en\":\"Notice\""), write);
        assertEquals(2, count);
    }

    @Test void adminBroadcastsWithoutEnumeratingUsersInSpring() {
        admin = true;
        service.adminBroadcast("Bearer test-token", "Thông báo", "Notice");
        assertEquals(1, writes.size());
        String write = writes.getFirst();
        assertTrue(write.contains("/rest/v1/rpc/admin_send_broadcast"), write);
        assertFalse(write.contains("recipient"), write);
    }
}
