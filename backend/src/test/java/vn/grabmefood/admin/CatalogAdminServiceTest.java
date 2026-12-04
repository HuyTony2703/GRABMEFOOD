package vn.grabmefood.admin;

import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.junit.jupiter.api.*;
import static org.junit.jupiter.api.Assertions.*;
import vn.grabmefood.collection.*;

class CatalogAdminServiceTest {
    private HttpServer upstream;
    private CatalogAdminService service;
    private boolean admin = true, active = true, exists = true, denyWrite = false;
    private boolean previouslyPublished = true, disappearsBeforePatch = false;
    private final List<String> catalogRequests = new ArrayList<>();
    private final List<String> writes = new ArrayList<>();
    private static final UUID ID = UUID.fromString("00000000-0000-0000-0000-000000000003");

    @BeforeEach void start() throws Exception {
        upstream = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        upstream.createContext("/", exchange -> {
            String path = exchange.getRequestURI().getPath();
            String method = exchange.getRequestMethod();
            String response = "[]";
            int status = 200;
            if (path.equals("/auth/v1/user")) response = "{\"id\":\"" + ID + "\"}";
            else if (path.equals("/rest/v1/rpc/is_active")) response = String.valueOf(active);
            else if (path.equals("/rest/v1/rpc/is_admin")) response = String.valueOf(admin);
            else {
                catalogRequests.add(method + " " + path);
                assertEquals("Bearer fixture", exchange.getRequestHeaders().getFirst("Authorization"));
                if ("PATCH".equals(method) || "POST".equals(method)) {
                    writes.add(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
                    if (denyWrite) { status = 403; response = "{\"message\":\"private upstream\"}"; }
                    else response = exists && !disappearsBeforePatch
                        ? "[{\"id\":\"" + ID + "\",\"is_public\":true}]" : "[]";
                } else response = exists
                    ? "[{\"id\":\"" + ID + "\",\"published_at\":"
                        + (previouslyPublished ? "\"2026-01-01T00:00:00Z\"" : "null") + "}]" : "[]";
            }
            byte[] bytes = response.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(status, bytes.length);
            exchange.getResponseBody().write(bytes);
            exchange.close();
        });
        upstream.start();
        String url = "http://127.0.0.1:" + upstream.getAddress().getPort();
        service = new CatalogAdminService(new SupabaseCaller(url, "public-fixture"),
            new UserDataApi(url, "public-fixture"));
    }

    @AfterEach void stop() { upstream.stop(0); }

    @Test void nonAdminCannotReadOrWriteCatalog() {
        admin = false;
        assertThrows(CatalogAdminService.AdminRequired.class, () -> service.list("Bearer fixture", "restaurant"));
        assertThrows(CatalogAdminService.AdminRequired.class,
            () -> service.setVisibility("Bearer fixture", "restaurant", ID, true));
        assertTrue(catalogRequests.isEmpty());
    }

    @Test void lockedCallerCannotReadOrWriteCatalog() {
        active = false;
        assertThrows(SupabaseCaller.AccessDenied.class, () -> service.list("Bearer fixture", "restaurant"));
        assertThrows(SupabaseCaller.AccessDenied.class,
            () -> service.setVisibility("Bearer fixture", "restaurant", ID, true));
        assertTrue(catalogRequests.isEmpty());
    }

    @Test void unknownKindCannotSelectArbitraryTable() {
        assertThrows(IllegalArgumentException.class, () -> service.list("Bearer fixture", "account_states"));
        assertTrue(catalogRequests.isEmpty());
    }

    @Test void listUsesWhitelistedCatalogTableAndCallerJwt() {
        assertEquals(1, service.list("Bearer fixture", "dish").size());
        assertEquals(List.of("GET /rest/v1/dishes"), catalogRequests);
    }

    @Test void republishingRestaurantNeverChangesDishVisibilityOrPublicationDate() {
        assertEquals(1, service.setVisibility("Bearer fixture", "restaurant", ID, true).size());
        assertEquals(List.of("GET /rest/v1/restaurants", "PATCH /rest/v1/restaurants"), catalogRequests);
        assertTrue(writes.getFirst().contains("\"is_public\":true"));
        assertFalse(writes.getFirst().contains("published_at"));
    }

    @Test void hidingRestaurantOnlyChangesItsOwnVisibility() {
        service.setVisibility("Bearer fixture", "restaurant", ID, false);
        assertEquals(List.of("{\"is_public\":false}"), writes);
    }

    @Test void missingTargetDoesNotWriteOrReportSuccess() {
        exists = false;
        assertThrows(CatalogAdminService.NotFound.class,
            () -> service.setVisibility("Bearer fixture", "restaurant", ID, true));
        assertTrue(writes.isEmpty());
    }

    @Test void upstreamWriteDenialRemainsDenied() {
        denyWrite = true;
        assertThrows(SupabaseCaller.AccessDenied.class,
            () -> service.setVisibility("Bearer fixture", "restaurant", ID, true));
    }

    @Test void firstPublicationProvidesRequiredTimestamp() {
        previouslyPublished = false;
        service.setVisibility("Bearer fixture", "article", ID, true);
        assertTrue(writes.getFirst().contains("\"published_at\":"));
        assertTrue(writes.getFirst().contains("\"is_public\":true"));
    }

    @Test void hidingNeverSetsPublicationTimestamp() {
        previouslyPublished = false;
        service.setVisibility("Bearer fixture", "dish", ID, false);
        assertEquals(List.of("{\"is_public\":false}"), writes);
    }

    @Test void disappearanceBetweenReadAndPatchCannotReportSuccess() {
        disappearsBeforePatch = true;
        assertThrows(CatalogAdminService.NotFound.class,
            () -> service.setVisibility("Bearer fixture", "restaurant", ID, true));
        assertEquals(1, writes.size());
    }

    @Test void createPublicDishUsesCallerJwtAndServerPublicationTime() {
        var input = Map.<String, Object>of("restaurant_id", ID.toString(), "name_vi", "Món",
            "name_en", "Dish", "is_public", true);
        assertEquals(1, service.create("Bearer fixture", "dish", input).size());
        assertEquals(List.of("POST /rest/v1/dishes"), catalogRequests);
        assertTrue(writes.getFirst().contains("\"published_at\":"));
        assertTrue(writes.getFirst().contains("\"restaurant_id\":\"" + ID + "\""));
    }

    @Test void createHiddenArticleHasNoPublicationTime() {
        service.create("Bearer fixture", "article", Map.of("slug", "bai-viet",
            "title_vi", "Tiêu đề", "title_en", "Title", "is_public", false));
        assertFalse(writes.getFirst().contains("published_at"));
    }

    @Test void contentUpdateDoesNotPublishOrChangeOtherTables() {
        service.update("Bearer fixture", "restaurant", ID, Map.of("name_vi", "Quán mới"));
        assertEquals(List.of("PATCH /rest/v1/restaurants"), catalogRequests);
        assertEquals(List.of("{\"name_vi\":\"Quán mới\"}"), writes);
    }

    @Test void nonAdminCreateAndUpdateNeverReachCatalog() {
        admin = false;
        assertThrows(CatalogAdminService.AdminRequired.class,
            () -> service.create("Bearer fixture", "article", Map.of()));
        assertThrows(CatalogAdminService.AdminRequired.class,
            () -> service.update("Bearer fixture", "restaurant", ID, Map.of("name_vi", "X")));
        assertTrue(catalogRequests.isEmpty());
    }

    @Test void missingUpdateOrEmptyCreateResponseCannotReportSuccess() {
        exists = false;
        assertThrows(CatalogAdminService.NotFound.class,
            () -> service.update("Bearer fixture", "restaurant", ID, Map.of("name_vi", "X")));
        assertThrows(SupabaseCaller.UpstreamFailure.class,
            () -> service.create("Bearer fixture", "article", Map.of("slug", "x",
                "title_vi", "X", "title_en", "X", "is_public", false)));
    }
}
