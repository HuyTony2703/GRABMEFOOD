package vn.grabmefood.admin;

import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import vn.grabmefood.collection.SupabaseCaller;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class CatalogAdminControllerTest {
    private CatalogAdminService service;
    private MockMvc mvc;
    private static final UUID ID = UUID.fromString("00000000-0000-0000-0000-000000000003");

    @BeforeEach void setup() {
        service = mock(CatalogAdminService.class);
        mvc = MockMvcBuilders.standaloneSetup(new CatalogAdminController(service)).build();
    }

    @Test void missingAuthDeniedWithoutCallingService() throws Exception {
        mvc.perform(get("/api/admin/catalog/restaurant")).andExpect(status().isUnauthorized())
            .andExpect(header().string("Cache-Control", "no-store"));
        verifyNoInteractions(service);
    }

    @Test void nonAdminReturns403() throws Exception {
        when(service.list("Bearer fixture", "restaurant")).thenThrow(new CatalogAdminService.AdminRequired());
        mvc.perform(get("/api/admin/catalog/restaurant").header("Authorization", "Bearer fixture"))
            .andExpect(status().isForbidden());
    }

    @Test void visibilityRequiresExplicitBoolean() throws Exception {
        mvc.perform(patch("/api/admin/catalog/restaurant/" + ID + "/visibility")
            .header("Authorization", "Bearer fixture").contentType("application/json").content("{}"))
            .andExpect(status().isBadRequest());
        verifyNoInteractions(service);
    }

    @Test void visibilityReturnsConfirmedRowsAndNoStore() throws Exception {
        when(service.setVisibility("Bearer fixture", "restaurant", ID, false))
            .thenReturn(List.of(Map.of("id", ID.toString(), "is_public", false)));
        mvc.perform(patch("/api/admin/catalog/restaurant/" + ID + "/visibility")
            .header("Authorization", "Bearer fixture").contentType("application/json").content("{\"visible\":false}"))
            .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
            .andExpect(jsonPath("$[0].is_public").value(false));
    }

    @Test void missingTargetReturns404() throws Exception {
        when(service.setVisibility("Bearer fixture", "restaurant", ID, true))
            .thenThrow(new CatalogAdminService.NotFound());
        mvc.perform(patch("/api/admin/catalog/restaurant/" + ID + "/visibility")
            .header("Authorization", "Bearer fixture").contentType("application/json").content("{\"visible\":true}"))
            .andExpect(status().isNotFound());
    }

    @Test void upstreamFailureDoesNotLeakDetails() throws Exception {
        when(service.list("Bearer fixture", "restaurant")).thenThrow(new SupabaseCaller.UpstreamFailure());
        mvc.perform(get("/api/admin/catalog/restaurant").header("Authorization", "Bearer fixture"))
            .andExpect(status().isServiceUnavailable())
            .andExpect(content().json("{\"error\":\"upstream_unavailable\"}"));
    }

    @Test void createReturns201WithConfirmedRow() throws Exception {
        var body = Map.<String, Object>of("slug", "demo", "title_vi", "X", "title_en", "X", "is_public", false);
        when(service.create("Bearer fixture", "article", body)).thenReturn(List.of(Map.of("id", ID.toString())));
        mvc.perform(post("/api/admin/catalog/article").header("Authorization", "Bearer fixture")
            .contentType("application/json")
            .content("{\"slug\":\"demo\",\"title_vi\":\"X\",\"title_en\":\"X\",\"is_public\":false}"))
            .andExpect(status().isCreated()).andExpect(header().string("Cache-Control", "no-store"))
            .andExpect(jsonPath("$[0].id").value(ID.toString()));
    }

    @Test void updateReturnsConfirmedRow() throws Exception {
        when(service.update("Bearer fixture", "restaurant", ID, Map.of("name_vi", "X")))
            .thenReturn(List.of(Map.of("name_vi", "X")));
        mvc.perform(patch("/api/admin/catalog/restaurant/" + ID).header("Authorization", "Bearer fixture")
            .contentType("application/json").content("{\"name_vi\":\"X\"}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].name_vi").value("X"));
    }

    @Test void duplicateSlugReturnsConflictWithoutUpstreamBody() throws Exception {
        when(service.create(eq("Bearer fixture"), eq("article"), anyMap()))
            .thenThrow(new vn.grabmefood.collection.CollectionService.Conflict());
        mvc.perform(post("/api/admin/catalog/article").header("Authorization", "Bearer fixture")
            .contentType("application/json").content("{}"))
            .andExpect(status().isConflict()).andExpect(content().json("{\"error\":\"conflict\"}"));
    }
}
