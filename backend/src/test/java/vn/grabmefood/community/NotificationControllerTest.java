package vn.grabmefood.community;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class NotificationControllerTest {
    @Test void unauthenticatedListIsRejected() throws Exception {
        MockMvcBuilders.standaloneSetup(new NotificationController(null))
            .build().perform(get("/api/notifications"))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.error").value("access_denied"))
            .andExpect(header().string("Cache-Control", "no-store"));
    }

    @Test void unauthenticatedMarkReadIsRejected() throws Exception {
        MockMvcBuilders.standaloneSetup(new NotificationController(null))
            .build().perform(patch("/api/notifications/00000000-0000-0000-0000-000000000007/read"))
            .andExpect(status().isUnauthorized())
            .andExpect(header().string("Cache-Control", "no-store"));
    }

    @Test void unauthenticatedMarkAllIsRejected() throws Exception {
        MockMvcBuilders.standaloneSetup(new NotificationController(null))
            .build().perform(post("/api/notifications/read-all"))
            .andExpect(status().isUnauthorized())
            .andExpect(header().string("Cache-Control", "no-store"));
    }

    @Test void unauthenticatedAdminSendIsRejected() throws Exception {
        MockMvcBuilders.standaloneSetup(new NotificationController(null))
            .build().perform(post("/api/admin/notifications")
                .contentType("application/json")
                .content("{\"messageVi\":\"Thông báo\",\"messageEn\":\"Notice\"}"))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.error").value("access_denied"))
            .andExpect(header().string("Cache-Control", "no-store"));
    }
}
