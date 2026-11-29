package vn.grabmefood.community;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class CommentControllerTest {
    @Test void unauthenticatedCommentIsRejectedWithoutEchoingBody() throws Exception {
        MockMvcBuilders.standaloneSetup(new CommentController(null))
            .build().perform(post("/api/comments")
                .contentType("application/json")
                .content("{\"kind\":\"restaurant\",\"targetId\":\"00000000-0000-0000-0000-000000000003\",\"body\":\"Private\"}"))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.error").value("access_denied"))
            .andExpect(header().string("Cache-Control", "no-store"));
    }

    @Test void unauthenticatedReplyIsRejected() throws Exception {
        MockMvcBuilders.standaloneSetup(new CommentController(null))
            .build().perform(post("/api/comments/00000000-0000-0000-0000-000000000005/replies")
                .contentType("application/json")
                .content("{\"parentId\":\"00000000-0000-0000-0000-000000000005\",\"body\":\"Reply\"}"))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.error").value("access_denied"))
            .andExpect(header().string("Cache-Control", "no-store"));
    }

    @Test void unauthenticatedListIsRejected() throws Exception {
        MockMvcBuilders.standaloneSetup(new CommentController(null))
            .build().perform(get("/api/comments?kind=restaurant&targetId=00000000-0000-0000-0000-000000000003"))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.error").value("access_denied"))
            .andExpect(header().string("Cache-Control", "no-store"));
    }

    @Test void unauthenticatedUpdateIsRejected() throws Exception {
        MockMvcBuilders.standaloneSetup(new CommentController(null))
            .build().perform(patch("/api/comments/00000000-0000-0000-0000-000000000006")
                .contentType("application/json")
                .content("{\"body\":\"Updated\"}"))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.error").value("access_denied"))
            .andExpect(header().string("Cache-Control", "no-store"));
    }

    @Test void unauthenticatedDeleteIsRejected() throws Exception {
        MockMvcBuilders.standaloneSetup(new CommentController(null))
            .build().perform(delete("/api/comments/00000000-0000-0000-0000-000000000006"))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.error").value("access_denied"))
            .andExpect(header().string("Cache-Control", "no-store"));
    }
}
