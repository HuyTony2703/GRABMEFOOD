package vn.grabmefood.collection;

import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class SupabaseHttpTransportTest {
    @Test void userAndPrivilegedClientsReuseConnectionWithoutSharingAuthorization() throws Exception {
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        var ports = new HashSet<Integer>();
        var credentials = new ArrayList<String>();
        server.createContext("/", exchange -> {
            ports.add(exchange.getRemoteAddress().getPort());
            credentials.add(exchange.getRequestHeaders().getFirst("apikey") + ":"
                + exchange.getRequestHeaders().getFirst("Authorization"));
            exchange.getRequestBody().readAllBytes();
            byte[] bytes = "true".getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, bytes.length);
            exchange.getResponseBody().write(bytes);
            exchange.close();
        });
        server.start();
        try {
            String url = "http://127.0.0.1:" + server.getAddress().getPort();
            assertEquals(true, new UserDataApi(url, "public-key")
                .rpc("Bearer caller", "is_active", Map.of()));
            assertEquals(true, new UserDataApi(url, "server-key")
                .rpc("Bearer server", "server-only", Map.of()));
            assertEquals(List.of("public-key:Bearer caller", "server-key:Bearer server"), credentials);
            assertEquals(1, ports.size(), "one pool avoids repeated TCP/TLS setup across lifecycle clients");
        } finally { server.stop(0); }
    }

    @Test void boundedSlowResponseCanFinishWithoutReplayingMutation() throws Exception {
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        var calls = new AtomicInteger();
        server.createContext("/", exchange -> {
            calls.incrementAndGet();
            exchange.getRequestBody().readAllBytes();
            try { Thread.sleep(11_000); }
            catch (InterruptedException e) { Thread.currentThread().interrupt(); }
            byte[] bytes = "true".getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, bytes.length);
            exchange.getResponseBody().write(bytes);
            exchange.close();
        });
        server.start();
        try {
            var client = new UserDataApi("http://127.0.0.1:" + server.getAddress().getPort(), "public-key");
            assertEquals(true, client.rpc("Bearer caller", "mutation", Map.of()));
            assertEquals(1, calls.get(), "a slow mutation must never be replayed automatically");
        } finally { server.stop(0); }
    }
}
