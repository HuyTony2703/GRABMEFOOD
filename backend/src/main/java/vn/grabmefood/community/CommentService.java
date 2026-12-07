package vn.grabmefood.community;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpMethod;
import vn.grabmefood.collection.SupabaseCaller;
import vn.grabmefood.collection.UserDataApi;

/** Comment creation through the caller's own JWT and existing Data API RLS. */
public final class CommentService {
    private final SupabaseCaller caller;
    private final UserDataApi data;

    public CommentService(SupabaseCaller caller, UserDataApi data) {
        this.caller = caller;
        this.data = data;
    }

    public List<Map<String, Object>> create(String authorization, String kind, UUID targetId, String body) {
        UUID author = caller.requireActiveUser(authorization);
        if (!"restaurant".equals(kind) && !"dish".equals(kind)) throw new IllegalArgumentException();
        if (targetId == null || body == null || body.strip().isEmpty()
            || body.strip().length() > 2000) throw new IllegalArgumentException();
        String table = "restaurant".equals(kind) ? "restaurants" : "dishes";
        Map<String, String> filters = Map.of("id", "eq." + targetId, "is_public", "eq.true");
        if (data.read(authorization, table, "id", filters, "id.asc").isEmpty()) {
            throw new CommentNotFound();
        }
        return data.write(authorization, HttpMethod.POST, "comments", Map.of(),
            Map.of("author_id", author, "target_kind", kind, "target_id", targetId,
                "body", body.strip()));
    }

    public List<Map<String, Object>> reply(String authorization, UUID parentId, String body) {
        UUID author = caller.requireActiveUser(authorization);
        if (parentId == null || body == null || body.strip().isEmpty()
            || body.strip().length() > 2000) throw new IllegalArgumentException();
        List<Map<String, Object>> parent = data.read(authorization, "comments",
            "id,target_kind,target_id,parent_id", Map.of("id", "eq." + parentId), "id.asc");
        if (parent.isEmpty()) throw new CommentNotFound();
        Map<String, Object> p = parent.getFirst();
        if (p.get("parent_id") != null) throw new IllegalArgumentException("COMMENT_REPLY_DEPTH");
        String kind = (String) p.get("target_kind");
        UUID targetId = UUID.fromString((String) p.get("target_id"));
        return data.write(authorization, HttpMethod.POST, "comments", Map.of(),
            Map.of("author_id", author, "target_kind", kind, "target_id", targetId,
                "parent_id", parentId, "body", body.strip()));
    }

    public List<Map<String, Object>> list(String authorization, String kind, UUID targetId) {
        return list(authorization, kind, targetId, false);
    }

    public List<Map<String, Object>> listForModeration(String authorization, String kind, UUID targetId) {
        return list(authorization, kind, targetId, true);
    }

    private List<Map<String, Object>> list(String authorization, String kind, UUID targetId, boolean moderation) {
        caller.requireActiveUser(authorization);
        if (moderation && !caller.isAdmin(authorization)) throw new AccessDenied();
        if (!"restaurant".equals(kind) && !"dish".equals(kind)) throw new IllegalArgumentException();
        if (targetId == null) throw new IllegalArgumentException();
        String table = "restaurant".equals(kind) ? "restaurants" : "dishes";
        Map<String, String> filters = moderation ? Map.of("id", "eq." + targetId)
            : Map.of("id", "eq." + targetId, "is_public", "eq.true");
        if (data.read(authorization, table, "id", filters, "id.asc").isEmpty()) {
            throw new CommentNotFound();
        }
        return data.read(authorization, "comments",
            "id,author_id,target_kind,target_id,parent_id,body,created_at",
            Map.of("target_kind", "eq." + kind, "target_id", "eq." + targetId),
            "created_at.asc");
    }

    public List<Map<String, Object>> update(String authorization, UUID commentId, String body) {
        UUID author = caller.requireActiveUser(authorization);
        if (commentId == null || body == null || body.strip().isEmpty()
            || body.strip().length() > 2000) throw new IllegalArgumentException();
        List<Map<String, Object>> existing = data.read(authorization, "comments",
            "id,author_id", Map.of("id", "eq." + commentId), "id.asc");
        if (existing.isEmpty()) throw new CommentNotFound();
        if (!author.equals(UUID.fromString((String) existing.getFirst().get("author_id")))) {
            throw new AccessDenied();
        }
        var updated=data.write(authorization, HttpMethod.PATCH, "comments",
            Map.of("id", "eq." + commentId), Map.of("body", body.strip()));
        if(updated.isEmpty()) throw new CommentNotFound();
        if(updated.size()!=1) throw new SupabaseCaller.UpstreamFailure();
        return updated;
    }

    public void delete(String authorization, UUID commentId) {
        UUID author = caller.requireActiveUser(authorization);
        if (commentId == null) throw new IllegalArgumentException();
        List<Map<String, Object>> existing = data.read(authorization, "comments",
            "id,author_id", Map.of("id", "eq." + commentId), "id.asc");
        if (existing.isEmpty()) throw new CommentNotFound();
        if (!author.equals(UUID.fromString((String) existing.getFirst().get("author_id")))
            && !caller.isAdmin(authorization)) {
            throw new AccessDenied();
        }
        var deleted=data.write(authorization, HttpMethod.DELETE, "comments",
            Map.of("id", "eq." + commentId), null);
        if(deleted.isEmpty()) throw new CommentNotFound();
        if(deleted.size()!=1) throw new SupabaseCaller.UpstreamFailure();
    }

    public static final class CommentNotFound extends RuntimeException {}
    public static final class AccessDenied extends RuntimeException {}
}
