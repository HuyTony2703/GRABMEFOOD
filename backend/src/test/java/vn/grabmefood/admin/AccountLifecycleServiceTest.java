package vn.grabmefood.admin;

import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.*;
import org.junit.jupiter.api.*;
import static org.junit.jupiter.api.Assertions.*;
import vn.grabmefood.collection.*;

class AccountLifecycleServiceTest {
    private HttpServer upstream;
    private AccountLifecycleService service;
    private boolean admin = true, authFails = false, completeFails = false, failFails = false;
    private boolean done = false, badReceipt = false, cleanupFails = false;
    private boolean stagingPresent = true, storageFails = false;
    private int deleteStatus = 200;
    private String action = "lock";
    private final List<String> steps = new ArrayList<>();
    private static final UUID ACTOR = UUID.fromString("00000000-0000-0000-0000-000000000001");
    private static final UUID TARGET = UUID.fromString("00000000-0000-0000-0000-000000000003");
    private static final UUID REQUEST = UUID.fromString("00000000-0000-0000-0000-000000000007");

    @BeforeEach void start() throws Exception {
        upstream = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        upstream.createContext("/", exchange -> {
            String path = exchange.getRequestURI().getPath();
            String response = "{}", state = "pending";
            int status = 200;
            if (path.equals("/auth/v1/user")) response = "{\"id\":\"" + ACTOR + "\"}";
            else if (path.endsWith("/is_active")) response = "true";
            else if (path.endsWith("/is_admin")) response = String.valueOf(admin);
            else if (path.equals("/storage/v1/object/list/gmf-staging")) {
                steps.add("storage-list");
                assertEquals("Bearer server-fixture", exchange.getRequestHeaders().getFirst("Authorization"));
                response = stagingPresent ? "[{\"name\":\"" + REQUEST + ".png\",\"id\":\"" + REQUEST + "\"}]" : "[]";
                status = storageFails ? 500 : 200;
            } else if (path.equals("/storage/v1/object/gmf-staging")) {
                steps.add("storage-delete"); stagingPresent = false; response = "[]";
            }
            else if (path.contains("/auth/v1/admin/users/")) {
                steps.add("auth");
                assertEquals("Bearer server-fixture", exchange.getRequestHeaders().getFirst("Authorization"));
                status = authFails ? 500 : (exchange.getRequestMethod().equals("DELETE") ? deleteStatus : 200);
                response = exchange.getRequestMethod().equals("DELETE") ? "{}" : "{\"id\":\"" + TARGET + "\"}";
            } else {
                if (path.endsWith("/begin_account_operation") || path.endsWith("/get_account_operation")) {
                    steps.add("reserve");
                    assertEquals("Bearer caller", exchange.getRequestHeaders().getFirst("Authorization"));
                    state = done ? "complete" : "pending";
                } else {
                    assertEquals("Bearer server-fixture", exchange.getRequestHeaders().getFirst("Authorization"));
                    if (path.endsWith("/claim_account_operation")) {
                        steps.add("claim");
                    } else if (path.endsWith("/complete_account_operation")) {
                        steps.add("complete"); status = completeFails ? 500 : 200; state = "complete";
                    } else if (path.endsWith("/fail_account_operation")) {
                        steps.add("partial"); status = failFails ? 500 : 200; state = "partial";
                    } else { status = 500; }
                }
                response = "[{\"id\":\"" + REQUEST + "\",\"actor_id\":\"" + (badReceipt ? TARGET : ACTOR)
                    + "\",\"target_id\":\"" + TARGET + "\",\"action\":\"" + action
                    + "\",\"execution_token\":\"" + REQUEST + "\",\"status\":\"" + state + "\",\"completed_at\":"
                    + ("complete".equals(state) ? "\"2026-12-03T00:00:00Z\"" : "null") + "}]";
            }
            byte[] bytes = response.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(status, bytes.length);
            exchange.getResponseBody().write(bytes); exchange.close();
        });
        upstream.start();
        service = makeService(true);
    }

    private AccountLifecycleService makeService(boolean cleanupEnabled) {
        String url = "http://127.0.0.1:" + upstream.getAddress().getPort();
        return new AccountLifecycleService(new SupabaseCaller(url, "public-fixture"),
            new UserDataApi(url, "public-fixture"), new UserDataApi(url, "server-fixture"),
            "Bearer server-fixture", new SupabaseAuthAdmin(url, "server-fixture"), Duration.ofDays(1),
            cleanupEnabled ? target -> {
                assertEquals(TARGET, target); steps.add("cleanup");
                if (cleanupFails) throw new SupabaseCaller.UpstreamFailure();
            } : null);
    }

    @AfterEach void stop() { upstream.stop(0); }

    @Test void lockReservesBeforeAuthAndOnlyThenCompletes() {
        assertEquals("complete", service.execute("Bearer caller", REQUEST, TARGET, action).status());
        assertEquals(List.of("reserve", "claim", "auth", "complete"), steps);
    }
    @Test void nonAdminOrSelfNeverReserveOrCallAuthAdmin() {
        admin = false;
        assertThrows(CatalogAdminService.AdminRequired.class, () -> service.execute("Bearer caller", REQUEST, TARGET, action));
        admin = true;
        assertThrows(CatalogAdminService.AdminRequired.class, () -> service.execute("Bearer caller", REQUEST, ACTOR, action));
        assertTrue(steps.isEmpty());
    }
    @Test void completedRequestIsNotExecutedAgain() {
        done = true;
        assertEquals("complete", service.execute("Bearer caller", REQUEST, TARGET, action).status());
        assertEquals(List.of("reserve"), steps);
    }
    @Test void unbanFailureCannotReachDatabaseUnlock() {
        action = "unlock"; authFails = true;
        assertEquals("partial", service.execute("Bearer caller", REQUEST, TARGET, action).status());
        assertEquals(List.of("reserve", "claim", "auth", "partial"), steps);
    }
    @Test void completionFailureIsPartialNotSuccessful() {
        completeFails = true;
        assertEquals("partial", service.execute("Bearer caller", REQUEST, TARGET, action).status());
        assertEquals(List.of("reserve", "claim", "auth", "complete", "partial"), steps);
    }
    @Test void failedReceiptWriteDoesNotInventConfirmedPartial() {
        authFails = true; failFails = true;
        assertThrows(AccountLifecycleService.Unconfirmed.class, () -> service.execute("Bearer caller", REQUEST, TARGET, action));
    }
    @Test void wrongReceiptActorCannotTriggerPrivilegedSideEffects() {
        badReceipt = true;
        assertThrows(SupabaseCaller.UpstreamFailure.class, () -> service.execute("Bearer caller", REQUEST, TARGET, action));
        assertEquals(List.of("reserve"), steps);
    }
    @Test void deleteRequiresCleanupAndCompletesAfterAuth() {
        action = "delete";
        assertEquals("complete", service.execute("Bearer caller", REQUEST, TARGET, action).status());
        assertEquals(List.of("reserve", "claim", "cleanup", "auth", "complete"), steps);
    }
    @Test void configuredControllerDeletesOnlyAfterRealStorageTransportConfirmsEmpty() {
        action = "delete";
        String url = "http://127.0.0.1:" + upstream.getAddress().getPort();
        var controller = new AccountLifecycleController(url, "public-fixture", "server-fixture", "P1D",
            "gmf-staging", "gmf-public");
        var result = controller.execute("Bearer caller", TARGET, new AccountLifecycleController.Command(REQUEST, action));
        assertEquals(200, result.getStatusCode().value());
        assertEquals(List.of("reserve", "claim", "storage-list", "storage-delete", "storage-list", "auth", "complete"), steps);
    }
    @Test void configuredControllerDoesNotDeleteAuthWhenStorageFails() {
        action = "delete"; storageFails = true;
        String url = "http://127.0.0.1:" + upstream.getAddress().getPort();
        var controller = new AccountLifecycleController(url, "public-fixture", "server-fixture", "P1D",
            "gmf-staging", "gmf-public");
        var result = controller.execute("Bearer caller", TARGET, new AccountLifecycleController.Command(REQUEST, action));
        assertEquals(202, result.getStatusCode().value());
        assertEquals(List.of("reserve", "claim", "storage-list", "partial"), steps);
    }
    @Test void missingBucketConfigurationStillBlocksDeleteBeforeReservation() {
        action = "delete";
        String url = "http://127.0.0.1:" + upstream.getAddress().getPort();
        var controller = new AccountLifecycleController(url, "public-fixture", "server-fixture", "P1D");
        assertThrows(SupabaseCaller.UpstreamFailure.class,
            () -> controller.execute("Bearer caller", TARGET, new AccountLifecycleController.Command(REQUEST, action)));
        assertTrue(steps.isEmpty());
    }
    @Test void missingCleanupDisablesDeleteWithoutFreezingTarget() {
        action = "delete"; service = makeService(false);
        assertThrows(SupabaseCaller.UpstreamFailure.class, () -> service.execute("Bearer caller", REQUEST, TARGET, action));
        assertTrue(steps.isEmpty());
    }
    @Test void cleanupFailureCannotDeleteAuthUser() {
        action = "delete"; cleanupFails = true;
        assertEquals("partial", service.execute("Bearer caller", REQUEST, TARGET, action).status());
        assertEquals(List.of("reserve", "claim", "cleanup", "partial"), steps);
    }
    @Test void retriedDeleteWithAuth404StillNeedsDatabaseConfirmation() {
        action = "delete"; deleteStatus = 404; completeFails = true;
        assertEquals("partial", service.execute("Bearer caller", REQUEST, TARGET, action).status());
        assertEquals(List.of("reserve", "claim", "cleanup", "auth", "complete", "partial"), steps);
    }
    @Test void readsReceiptThroughCallerJwtWithoutAuthAdmin() {
        assertEquals(REQUEST, service.get("Bearer caller", REQUEST).id());
        assertEquals(List.of("reserve"), steps);
    }
}
