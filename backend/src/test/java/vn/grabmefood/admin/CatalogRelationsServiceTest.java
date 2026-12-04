package vn.grabmefood.admin;

import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.junit.jupiter.api.*;
import static org.junit.jupiter.api.Assertions.*;
import vn.grabmefood.collection.*;

class CatalogRelationsServiceTest {
    private HttpServer upstream;
    private CatalogRelationsService service;
    private boolean admin = true, active = true, missing = false, emptyWrite = false;
    private final List<String> requests = new ArrayList<>(), bodies = new ArrayList<>();
    private static final UUID OWNER = UUID.fromString("00000000-0000-0000-0000-000000000001");
    private static final UUID TARGET = UUID.fromString("00000000-0000-0000-0000-000000000003");

    @BeforeEach void start() throws Exception {
        upstream = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        upstream.createContext("/", exchange -> {
            String path = exchange.getRequestURI().getPath(), method = exchange.getRequestMethod();
            String response;
            if (path.equals("/auth/v1/user")) response = "{\"id\":\"" + OWNER + "\"}";
            else if (path.equals("/rest/v1/rpc/is_active")) response = String.valueOf(active);
            else if (path.equals("/rest/v1/rpc/is_admin")) response = String.valueOf(admin);
            else {
                requests.add(method + " " + exchange.getRequestURI().toString());
                assertEquals("Bearer fixture", exchange.getRequestHeaders().getFirst("Authorization"));
                if (!method.equals("GET")) bodies.add(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
                response = missing || (!method.equals("GET") && emptyWrite) ? "[]" : "[{\"id\":\"" + TARGET + "\"}]";
            }
            byte[] bytes = response.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, bytes.length);
            exchange.getResponseBody().write(bytes); exchange.close();
        });
        upstream.start();
        String url = "http://127.0.0.1:" + upstream.getAddress().getPort();
        service = new CatalogRelationsService(new SupabaseCaller(url, "public-fixture"),
            new UserDataApi(url, "public-fixture"));
    }
    @AfterEach void stop() { upstream.stop(0); }

    @Test void nonAdminAndLockedCannotReadOrChangeRelations() {
        admin = false;
        assertThrows(CatalogAdminService.AdminRequired.class, () -> service.areas("Bearer fixture"));
        assertThrows(CatalogAdminService.AdminRequired.class,
            () -> service.addArea("Bearer fixture", OWNER, TARGET));
        active = false;
        assertThrows(SupabaseCaller.AccessDenied.class,
            () -> service.selectionItems("Bearer fixture", OWNER));
        assertTrue(requests.isEmpty());
    }

    @Test void areaLinkUsesVerifiedParentAndTargetNotClientOwnership() {
        assertEquals(1, service.addArea("Bearer fixture", OWNER, TARGET).size());
        assertTrue(requests.get(0).startsWith("GET /rest/v1/restaurants?"));
        assertTrue(requests.get(1).startsWith("GET /rest/v1/areas?"));
        assertEquals("POST /rest/v1/restaurant_areas", requests.getLast());
        assertTrue(bodies.getFirst().contains("\"restaurant_id\":\"" + OWNER + "\""));
        assertTrue(bodies.getFirst().contains("\"area_id\":\"" + TARGET + "\""));
    }

    @Test void missingParentCannotCreateLink() {
        missing = true;
        assertThrows(CatalogAdminService.NotFound.class, () -> service.addArea("Bearer fixture", OWNER, TARGET));
        assertTrue(bodies.isEmpty());
    }

    @Test void selectionLinkOnlyAllowsRestaurantOrDishAndRetainsPosition() {
        assertThrows(IllegalArgumentException.class,
            () -> service.addSelectionItem("Bearer fixture", OWNER, "account_states", TARGET, 0));
        assertTrue(requests.isEmpty());
        service.addSelectionItem("Bearer fixture", OWNER, "dish", TARGET, 7);
        assertEquals("POST /rest/v1/selection_items", requests.getLast());
        assertTrue(bodies.getFirst().contains("\"position\":7"));
        assertTrue(bodies.getFirst().contains("\"item_kind\":\"dish\""));
    }

    @Test void removalFiltersBothParentAndTarget() {
        service.removeArea("Bearer fixture", OWNER, TARGET);
        String request = requests.getLast();
        assertTrue(request.startsWith("DELETE /rest/v1/restaurant_areas?"));
        assertTrue(request.contains("restaurant_id=eq." + OWNER));
        assertTrue(request.contains("area_id=eq." + TARGET));
        service.removeSelectionItem("Bearer fixture", OWNER, "restaurant", TARGET);
        request = requests.getLast();
        assertTrue(request.contains("selection_id=eq." + OWNER));
        assertTrue(request.contains("item_kind=eq.restaurant"));
        assertTrue(request.contains("item_id=eq." + TARGET));
    }

    @Test void missingDeleteOrEmptyInsertCannotReportSuccess() {
        emptyWrite = true;
        assertThrows(CatalogAdminService.NotFound.class, () -> service.removeArea("Bearer fixture", OWNER, TARGET));
        assertThrows(SupabaseCaller.UpstreamFailure.class, () -> service.addArea("Bearer fixture", OWNER, TARGET));
    }

    @Test void listsAreScopedToRequestedParent() {
        service.restaurantAreas("Bearer fixture", OWNER);
        assertTrue(requests.getLast().contains("restaurant_id=eq." + OWNER));
        service.selectionItems("Bearer fixture", OWNER);
        assertTrue(requests.getLast().contains("selection_id=eq." + OWNER));
        assertEquals(1, service.areas("Bearer fixture").size());
    }
    @Test void selectionPositionUpdatesOnlyTheBoundMembershipAndEmptyPatchIsNotFound() {
        service.setSelectionPosition("Bearer fixture", OWNER, "dish", TARGET, 8);
        assertTrue(requests.getLast().startsWith("PATCH /rest/v1/selection_items?"));
        assertTrue(requests.getLast().contains("selection_id=eq." + OWNER));
        assertTrue(requests.getLast().contains("item_id=eq." + TARGET));
        assertEquals("{\"position\":8}", bodies.getLast());
        emptyWrite = true;
        assertThrows(CatalogAdminService.NotFound.class, () -> service.setSelectionPosition("Bearer fixture", OWNER, "dish", TARGET, 1));
    }
}
