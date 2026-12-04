package vn.grabmefood.admin;

import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.junit.jupiter.api.*;
import static org.junit.jupiter.api.Assertions.*;

class SupabaseStagingCleanupTest {
    private HttpServer upstream;
    private SupabaseCatalogStorage storage;
    private int lists, deletes;
    private String listBody, deleteBody;
    private boolean absent, failDelete, malformed, keepObjects, failList;
    private int remaining = 1, removed;
    private static final UUID OWNER = UUID.fromString("00000000-0000-0000-0000-000000000001");
    private static final String FILE = "00000000-0000-0000-0000-000000000002.png";
    @BeforeEach void start() throws Exception {
        upstream = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        upstream.createContext("/", exchange -> {
            String path = exchange.getRequestURI().getPath();
            String body = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            assertEquals("Bearer fixture-server", exchange.getRequestHeaders().getFirst("Authorization"));
            assertFalse(path.contains("gmf-public"), "Catalog assets must survive account deletion");
            String result;
            int status = 200;
            if (path.equals("/storage/v1/object/list/gmf-staging")) {
                assertEquals("POST", exchange.getRequestMethod());
                lists++; listBody = body;
                result = absent ? "[]" : "[{\"name\":\"" + (malformed ? "../other.png" : FILE)
                    + "\",\"id\":\"00000000-0000-0000-0000-000000000004\"}]";
                if (!absent && remaining > 1) {
                    var rows = new ArrayList<String>();
                    for (int i = 0; i < Math.min(100, remaining); i++) {
                        String name = new UUID(0, removed + i + 2).toString() + ".png";
                        rows.add("{\"name\":\"" + name + "\",\"id\":\"" + UUID.randomUUID() + "\"}");
                    }
                    result = "[" + String.join(",", rows) + "]";
                } else if (!absent && removed > 0) {
                    result = "[{\"name\":\"" + new UUID(0, removed + 2) + ".png\",\"id\":\"" + OWNER + "\"}]";
                }
                if (failList) { status = 404; result = "{}"; }
            } else {
                assertEquals("/storage/v1/object/gmf-staging", path);
                assertEquals("DELETE", exchange.getRequestMethod());
                deletes++; deleteBody = body;
                if (failDelete) { status = 500; result = "{\"error\":\"private-provider\"}"; }
                else {
                    if (!keepObjects) {
                        int batch = Math.min(100, remaining);
                        remaining -= batch; removed += batch; absent = remaining == 0;
                    }
                    result = "[]";
                }
            }
            byte[] bytes = result.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(status, bytes.length);
            exchange.getResponseBody().write(bytes); exchange.close();
        });
        upstream.start();
        storage = new SupabaseCatalogStorage("http://127.0.0.1:" + upstream.getAddress().getPort(),
            "fixture-public", "fixture-server", "gmf-staging", "gmf-public");
    }
    @AfterEach void stop() { upstream.stop(0); }

    @Test void removesOnlyOwnStagingAndConfirmsEmptyRatherThanTrustingDeleteResponse() {
        storage.confirmCleanup(OWNER);
        assertEquals(2, lists); assertEquals(1, deletes);
        assertTrue(listBody.contains("\"prefix\":\"" + OWNER + "/\""));
        assertEquals("{\"prefixes\":[\"" + OWNER + "/" + FILE + "\"]}", deleteBody);
        storage.confirmCleanup(OWNER);
        assertEquals(1, deletes, "Retry of an already empty prefix must not delete anything else");
    }
    @Test void partialCleanupDoesNotReportCompleteAndCanBeRetried() {
        failDelete = true;
        assertThrows(SupabaseCatalogStorage.Unavailable.class, () -> storage.confirmCleanup(OWNER));
        assertEquals(1, lists); assertFalse(absent);
        failDelete = false; storage.confirmCleanup(OWNER);
        assertTrue(absent); assertEquals(3, lists);
    }
    @Test void malformedProviderPathNeverDeletesAnotherOwnersObjects() {
        malformed = true;
        assertThrows(SupabaseCatalogStorage.Unavailable.class, () -> storage.confirmCleanup(OWNER));
        assertEquals(0, deletes);
    }
    @Test void successfulDeleteThatLeavesObjectsIsNotReportedComplete() {
        keepObjects = true;
        assertThrows(SupabaseCatalogStorage.Unavailable.class, () -> storage.confirmCleanup(OWNER));
        assertEquals(2, lists); assertEquals(1, deletes);
    }
    @Test void missingBucketIsNotEquivalentToAnEmptyOwnedPrefix() {
        failList = true;
        assertThrows(SupabaseCatalogStorage.Unavailable.class, () -> storage.confirmCleanup(OWNER));
        assertEquals(0, deletes);
    }
    @Test void shrinkingPrefixOverOnePageIsFullyDrainedWithoutOffsetSkips() {
        remaining = 101;
        storage.confirmCleanup(OWNER);
        assertEquals(3, lists); assertEquals(2, deletes); assertEquals(101, removed);
        assertTrue(listBody.contains("\"offset\":0"));
        assertTrue(deleteBody.contains(OWNER + "/00000000-0000-0000-0000-000000000066.png"));
    }
}
