package vn.grabmefood.admin;

import java.util.UUID;
import org.junit.jupiter.api.*;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class AccountLifecycleControllerTest {
    private AccountLifecycleService service;
    private MockMvc mvc;
    private static final UUID TARGET = UUID.fromString("00000000-0000-0000-0000-000000000003");
    private static final UUID REQUEST = UUID.fromString("00000000-0000-0000-0000-000000000007");
    private String body() { return "{\"requestId\":\"" + REQUEST + "\",\"action\":\"lock\"}"; }

    @BeforeEach void setup() {
        service = mock(AccountLifecycleService.class);
        mvc = MockMvcBuilders.standaloneSetup(new AccountLifecycleController(service)).build();
    }

    @Test void missingAuthNeverCallsService() throws Exception {
        mvc.perform(post("/api/admin/accounts/" + TARGET + "/operations").contentType("application/json").content(body()))
            .andExpect(status().isUnauthorized()).andExpect(header().string("Cache-Control", "no-store"));
        verifyNoInteractions(service);
    }
    @Test void partialIs202NotComplete() throws Exception {
        when(service.execute("Bearer caller", REQUEST, TARGET, "lock"))
            .thenReturn(new AccountLifecycleService.Operation(REQUEST, TARGET, "lock", "partial", null));
        mvc.perform(post("/api/admin/accounts/" + TARGET + "/operations").header("Authorization", "Bearer caller")
            .contentType("application/json").content(body())).andExpect(status().isAccepted())
            .andExpect(jsonPath("$.status").value("partial")).andExpect(header().string("Cache-Control", "no-store"));
    }
    @Test void completeIs200AndReceiptCanBeRead() throws Exception {
        var operation = new AccountLifecycleService.Operation(REQUEST, TARGET, "lock", "complete", "2026-12-03T00:00:00Z");
        when(service.execute("Bearer caller", REQUEST, TARGET, "lock")).thenReturn(operation);
        when(service.get("Bearer caller", REQUEST)).thenReturn(operation);
        mvc.perform(post("/api/admin/accounts/" + TARGET + "/operations").header("Authorization", "Bearer caller")
            .contentType("application/json").content(body())).andExpect(status().isOk());
        mvc.perform(get("/api/admin/account-operations/" + REQUEST).header("Authorization", "Bearer caller"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.id").value(REQUEST.toString()));
    }
    @Test void nonAdminIs403() throws Exception {
        when(service.execute("Bearer caller", REQUEST, TARGET, "lock")).thenThrow(new CatalogAdminService.AdminRequired());
        mvc.perform(post("/api/admin/accounts/" + TARGET + "/operations").header("Authorization", "Bearer caller")
            .contentType("application/json").content(body())).andExpect(status().isForbidden());
    }
    @Test void unconfirmedIs503NotComplete() throws Exception {
        when(service.execute("Bearer caller", REQUEST, TARGET, "lock")).thenThrow(new AccountLifecycleService.Unconfirmed());
        mvc.perform(post("/api/admin/accounts/" + TARGET + "/operations").header("Authorization", "Bearer caller")
            .contentType("application/json").content(body())).andExpect(status().isServiceUnavailable())
            .andExpect(content().json("{\"error\":\"operation_unconfirmed\"}"));
    }
    @Test void missingRequestIdIs400WithoutServiceCall() throws Exception {
        mvc.perform(post("/api/admin/accounts/" + TARGET + "/operations").header("Authorization", "Bearer caller")
            .contentType("application/json").content("{\"action\":\"lock\"}")).andExpect(status().isBadRequest());
        verifyNoInteractions(service);
    }
    @Test void absentServerConfigurationDisablesEndpoint() throws Exception {
        mvc = MockMvcBuilders.standaloneSetup(new AccountLifecycleController("", "", "", "")).build();
        mvc.perform(post("/api/admin/accounts/" + TARGET + "/operations").header("Authorization", "Bearer caller")
            .contentType("application/json").content(body())).andExpect(status().isServiceUnavailable());
    }
}
