package vn.grabmefood.community;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpMethod;
import vn.grabmefood.collection.SupabaseCaller;
import vn.grabmefood.collection.UserDataApi;

/** Inbox and admin sends; notification creation stays inside DB triggers/RPC. */
public final class NotificationService {
    private static final int INBOX_LIMIT = 100;
    private final SupabaseCaller caller;
    private final UserDataApi data;

    public NotificationService(SupabaseCaller caller, UserDataApi data) {
        this.caller = caller;
        this.data = data;
    }

    public List<Map<String, Object>> list(String authorization) {
        UUID recipient = caller.requireActiveUser(authorization);
        List<Map<String, Object>> rows = data.readPage(authorization, "notifications",
            "id,kind,message_vi,message_en,target_kind,target_id,read_at,created_at",
            Map.of("recipient_id", "eq." + recipient), "created_at.desc", INBOX_LIMIT);
        return withTargetPaths(authorization, rows);
    }

    public List<Map<String, Object>> markRead(String authorization, UUID notificationId) {
        UUID recipient = caller.requireActiveUser(authorization);
        if (notificationId == null) throw new IllegalArgumentException();
        return data.write(authorization, HttpMethod.PATCH, "notifications",
            Map.of("id", "eq." + notificationId, "recipient_id", "eq." + recipient),
            Map.of("read_at", Instant.now().toString()));
    }

    public List<Map<String, Object>> markAllRead(String authorization) {
        UUID recipient = caller.requireActiveUser(authorization);
        return data.write(authorization, HttpMethod.PATCH, "notifications",
            Map.of("recipient_id", "eq." + recipient, "read_at", "is.null"),
            Map.of("read_at", Instant.now().toString()));
    }

    public Object adminSend(String authorization, UUID recipientId,
                            String messageVi, String messageEn) {
        caller.requireActiveUser(authorization);
        requireAdmin(authorization);
        if (recipientId == null) throw new IllegalArgumentException();
        Map<String, Object> params = new LinkedHashMap<>();
        params.put("p_recipient_user", recipientId);
        params.put("p_message_vi", requireMessage(messageVi));
        params.put("p_message_en", requireMessage(messageEn));
        return data.rpc(authorization, "admin_send_notification", params);
    }

    public Object adminBroadcast(String authorization, String messageVi, String messageEn) {
        caller.requireActiveUser(authorization);
        requireAdmin(authorization);
        Map<String, Object> params = new LinkedHashMap<>();
        params.put("p_message_vi", requireMessage(messageVi));
        params.put("p_message_en", requireMessage(messageEn));
        return data.rpc(authorization, "admin_send_broadcast", params);
    }

    /**
     * Resolves a navigable target path under the caller's real read rights, so a
     * hidden or deleted target resolves to null instead of a guessed link.
     * Admin messages have no target.
     */
    private List<Map<String, Object>> withTargetPaths(String authorization,
                                                      List<Map<String, Object>> rows) {
        Set<String> restaurantIds = new HashSet<>();
        Set<String> dishIds = new HashSet<>();
        Set<String> commentIds = new HashSet<>();
        for (Map<String, Object> row : rows) {
            String kind = (String) row.get("target_kind");
            String id = (String) row.get("target_id");
            if (id == null || kind == null) continue;
            if ("restaurant".equals(kind)) restaurantIds.add(id);
            else if ("dish".equals(kind)) dishIds.add(id);
            else if ("comment".equals(kind)) commentIds.add(id);
        }

        Map<String, String[]> commentTargets = new HashMap<>();
        if (!commentIds.isEmpty()) {
            for (Map<String, Object> c : data.readPage(authorization, "comments",
                "id,target_kind,target_id", inFilter(commentIds), "id.asc", commentIds.size())) {
                String kind = (String) c.get("target_kind");
                String targetId = (String) c.get("target_id");
                commentTargets.put((String) c.get("id"), new String[] {kind, targetId});
                if ("dish".equals(kind) && targetId != null) dishIds.add(targetId);
                else if ("restaurant".equals(kind) && targetId != null) restaurantIds.add(targetId);
            }
        }

        Map<String, String> dishRestaurant = new HashMap<>();
        if (!dishIds.isEmpty()) {
            for (Map<String, Object> d : data.readPage(authorization, "dishes",
                "id,restaurant_id", inFilter(dishIds), "id.asc", dishIds.size())) {
                dishRestaurant.put((String) d.get("id"), (String) d.get("restaurant_id"));
            }
        }

        Set<String> availableRestaurants = new HashSet<>();
        if (!restaurantIds.isEmpty()) {
            for (Map<String, Object> r : data.readPage(authorization, "restaurants",
                "id", inFilter(restaurantIds), "id.asc", restaurantIds.size())) {
                availableRestaurants.add((String) r.get("id"));
            }
        }

        List<Map<String, Object>> result = new ArrayList<>(rows.size());
        for (Map<String, Object> row : rows) {
            Map<String, Object> copy = new LinkedHashMap<>(row);
            copy.put("target_path", targetPath(row, commentTargets,
                dishRestaurant, availableRestaurants));
            result.add(copy);
        }
        return result;
    }

    private static String targetPath(Map<String, Object> row,
                                     Map<String, String[]> commentTargets,
                                     Map<String, String> dishRestaurant,
                                     Set<String> availableRestaurants) {
        String kind = (String) row.get("target_kind");
        String id = (String) row.get("target_id");
        if (kind == null || id == null) return null;
        if ("comment".equals(kind)) {
            String[] target = commentTargets.get(id);
            if (target == null) return null;
            kind = target[0];
            id = target[1];
            if (kind == null || id == null) return null;
        }
        if ("restaurant".equals(kind)) {
            return availableRestaurants.contains(id) ? "/quan/" + id : null;
        }
        if ("dish".equals(kind)) {
            String restaurantId = dishRestaurant.get(id);
            return restaurantId == null ? null : "/quan/" + restaurantId + "/mon/" + id;
        }
        return null;
    }

    private static Map<String, String> inFilter(Set<String> ids) {
        return Map.of("id", "in.(" + String.join(",", ids) + ")");
    }

    private void requireAdmin(String authorization) {
        if (!caller.isAdmin(authorization)) throw new AdminRequired();
    }

    private static String requireMessage(String message) {
        if (message == null) throw new IllegalArgumentException();
        String trimmed = message.strip();
        if (trimmed.isEmpty() || trimmed.length() > 500) throw new IllegalArgumentException();
        return trimmed;
    }

    public static final class AdminRequired extends RuntimeException {}
}
