package vn.grabmefood.admin;

import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.*;
import org.junit.jupiter.api.*;
import static org.junit.jupiter.api.Assertions.*;

class SupabaseAuthAdminTest {
    private HttpServer upstream;
    private SupabaseAuthAdmin client;
    private final List<String> methods = new ArrayList<>(), bodies = new ArrayList<>();
    private int status = 200;
    private boolean wrongId = false;
    private static final UUID USER = UUID.fromString("00000000-0000-0000-0000-000000000003");

    @BeforeEach void start() throws Exception {
        upstream = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        upstream.createContext("/", exchange -> {
            methods.add(exchange.getRequestMethod() + " " + exchange.getRequestURI().getPath());
            bodies.add(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            assertEquals("fixture-secret", exchange.getRequestHeaders().getFirst("apikey"));
            assertEquals("Bearer fixture-secret", exchange.getRequestHeaders().getFirst("Authorization"));
            String response = status == 200
                ? (exchange.getRequestMethod().equals("DELETE") ? "{}"
                    : "{\"id\":\"" + (wrongId ? UUID.randomUUID() : USER) + "\"}")
                : "{\"message\":\"private-provider-body fixture-secret\"}";
            if (status == 302) exchange.getResponseHeaders().set("Location", "/must-not-follow");
            byte[] bytes = response.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(status, bytes.length);
            exchange.getResponseBody().write(bytes); exchange.close();
        });
        upstream.start();
        client = new SupabaseAuthAdmin("http://127.0.0.1:" + upstream.getAddress().getPort(), "fixture-secret");
    }
    @AfterEach void stop() { upstream.stop(0); }

    @Test void banUsesUpdateUserByIdContract() {
        client.ban(USER, Duration.ofHours(24));
        assertEquals(List.of("PUT /auth/v1/admin/users/" + USER), methods);
        assertEquals(List.of("{\"ban_duration\":\"86400s\"}"), bodies);
    }

    @Test void unbanUsesNoneRatherThanEditingApplicationState() {
        client.unban(USER);
        assertEquals(List.of("{\"ban_duration\":\"none\"}"), bodies);
    }

    @Test void hardDeleteUsesExplicitNonSoftDelete() {
        client.delete(USER);
        assertEquals(List.of("DELETE /auth/v1/admin/users/" + USER), methods);
        assertEquals(List.of("{\"should_soft_delete\":false}"), bodies);
    }

    @Test void missingUserIsNotSilentlyReportedAsDeleted() {
        status = 404;
        assertThrows(SupabaseAuthAdmin.UserNotFound.class, () -> client.delete(USER));
    }

    @Test void providerFailuresDoNotLeakBodiesSecretsOrRetryDestructiveRequests() {
        for (int code : List.of(401, 403, 429, 500)) {
            methods.clear(); status = code;
            var error = assertThrows(SupabaseAuthAdmin.Unavailable.class, () -> client.delete(USER));
            assertFalse(error.toString().contains("fixture-secret"));
            assertFalse(error.toString().contains("private-provider-body"));
            assertNull(error.getCause());
            assertEquals(1, methods.size());
        }
    }

    @Test void redirectsAreNotFollowedAndWrongIdentityIsRejected() {
        status = 302;
        assertThrows(SupabaseAuthAdmin.Unavailable.class, () -> client.unban(USER));
        assertEquals(1, methods.size());
        status = 200; wrongId = true;
        assertThrows(SupabaseAuthAdmin.Unavailable.class, () -> client.unban(USER));
    }

    @Test void invalidDurationOrNullTargetNeverSendsRequest() {
        assertThrows(IllegalArgumentException.class, () -> client.ban(USER, Duration.ZERO));
        assertThrows(IllegalArgumentException.class, () -> client.ban(USER, Duration.ofMillis(500)));
        assertThrows(IllegalArgumentException.class, () -> client.delete(null));
        assertTrue(methods.isEmpty());
    }

    @Test void remoteHttpAndEmbeddedCredentialsAreRejected() {
        assertThrows(IllegalArgumentException.class, () -> new SupabaseAuthAdmin("http://example.com", "fixture-secret"));
        assertThrows(IllegalArgumentException.class, () -> new SupabaseAuthAdmin("https://user:pass@example.com", "fixture-secret"));
    }
}
