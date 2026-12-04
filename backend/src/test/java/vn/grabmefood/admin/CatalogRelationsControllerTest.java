package vn.grabmefood.admin;

import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class CatalogRelationsControllerTest {
    private CatalogRelationsService service;
    private MockMvc mvc;
    private static final UUID OWNER = UUID.fromString("00000000-0000-0000-0000-000000000001");
    private static final UUID TARGET = UUID.fromString("00000000-0000-0000-0000-000000000003");

    @BeforeEach void setup() {
        service = mock(CatalogRelationsService.class);
        mvc = MockMvcBuilders.standaloneSetup(new CatalogRelationsController(service)).build();
    }

    @Test void missingAuthReturns401AndNoStore() throws Exception {
        mvc.perform(get("/api/admin/catalog/areas")).andExpect(status().isUnauthorized())
            .andExpect(header().string("Cache-Control", "no-store"));
        verifyNoInteractions(service);
    }

    @Test void missingTargetInBodyIs400WithoutWrite() throws Exception {
        mvc.perform(post("/api/admin/catalog/restaurant/" + OWNER + "/areas")
            .header("Authorization", "Bearer fixture").contentType("application/json").content("{}"))
            .andExpect(status().isBadRequest());
        verifyNoInteractions(service);
    }

    @Test void areaLinkReturns201AndDelete204() throws Exception {
        when(service.addArea("Bearer fixture", OWNER, TARGET))
            .thenReturn(List.of(Map.of("restaurant_id", OWNER.toString(), "area_id", TARGET.toString())));
        mvc.perform(post("/api/admin/catalog/restaurant/" + OWNER + "/areas")
            .header("Authorization", "Bearer fixture").contentType("application/json")
            .content("{\"areaId\":\"" + TARGET + "\"}"))
            .andExpect(status().isCreated()).andExpect(jsonPath("$[0].area_id").value(TARGET.toString()));
        mvc.perform(delete("/api/admin/catalog/restaurant/" + OWNER + "/areas/" + TARGET)
            .header("Authorization", "Bearer fixture"))
            .andExpect(status().isNoContent()).andExpect(header().string("Cache-Control", "no-store"));
    }

    @Test void selectionItemPreservesExplicitPosition() throws Exception {
        when(service.addSelectionItem("Bearer fixture", OWNER, "dish", TARGET, 4))
            .thenReturn(List.of(Map.of("position", 4)));
        mvc.perform(post("/api/admin/catalog/editorial_selection/" + OWNER + "/items")
            .header("Authorization", "Bearer fixture").contentType("application/json")
            .content("{\"itemKind\":\"dish\",\"itemId\":\"" + TARGET + "\",\"position\":4}"))
            .andExpect(status().isCreated()).andExpect(jsonPath("$[0].position").value(4));
    }

    @Test void nonAdminReadIs403() throws Exception {
        when(service.areas("Bearer fixture")).thenThrow(new CatalogAdminService.AdminRequired());
        mvc.perform(get("/api/admin/catalog/areas").header("Authorization", "Bearer fixture"))
            .andExpect(status().isForbidden());
    }

    @Test void missingLinkDeleteReturns404NotSuccess() throws Exception {
        doThrow(new CatalogAdminService.NotFound()).when(service).removeSelectionItem("Bearer fixture", OWNER, "dish", TARGET);
        mvc.perform(delete("/api/admin/catalog/editorial_selection/" + OWNER + "/items/dish/" + TARGET)
            .header("Authorization", "Bearer fixture")).andExpect(status().isNotFound());
    }
    @Test void positionPatchRejectsFractionalOverflowAndUnknownFields() throws Exception {
        String path="/api/admin/catalog/editorial_selection/"+OWNER+"/items/dish/"+TARGET;
        for (String body:List.of("{\"position\":1.5}","{\"position\":2147483648}","{\"position\":2,\"itemId\":\"ignored\"}")) {
            mvc.perform(patch(path).header("Authorization","Bearer fixture").contentType("application/json").content(body))
                .andExpect(status().isBadRequest());
        }
        verifyNoInteractions(service);
    }
    @Test void positionPatchUsesConfirmedRowAndNoStore() throws Exception {
        when(service.setSelectionPosition("Bearer fixture", OWNER, "dish", TARGET, 8)).thenReturn(List.of(Map.of("position",8)));
        mvc.perform(patch("/api/admin/catalog/editorial_selection/"+OWNER+"/items/dish/"+TARGET)
            .header("Authorization","Bearer fixture").contentType("application/json").content("{\"position\":8}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].position").value(8))
            .andExpect(header().string("Cache-Control","no-store"));
    }
}
