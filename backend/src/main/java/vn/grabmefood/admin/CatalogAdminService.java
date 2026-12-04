package vn.grabmefood.admin;

import java.time.Instant;
import java.util.*;
import org.springframework.http.HttpMethod;
import vn.grabmefood.collection.SupabaseCaller;
import vn.grabmefood.collection.UserDataApi;

/** Admin Catalog operations retain the caller JWT; RLS checks again on write. */
public final class CatalogAdminService {
    private final SupabaseCaller caller;
    private final UserDataApi data;

    public CatalogAdminService(SupabaseCaller caller, UserDataApi data) {
        this.caller = caller;
        this.data = data;
    }

    public List<Map<String, Object>> list(String authorization, String kind) {
        requireAdmin(authorization);
        return data.read(authorization, table(kind), columns(kind), Map.of(), "created_at.desc,id.asc");
    }

    public List<Map<String, Object>> create(String authorization, String kind, Map<String, Object> input) {
        requireAdmin(authorization);
        String table = table(kind);
        var content = CatalogContent.validate(kind, input, true);
        if (Boolean.TRUE.equals(content.get("is_public"))) {
            content.put("published_at", Instant.now().toString());
        }
        var rows = data.write(authorization, HttpMethod.POST, table, Map.of(), content);
        if (rows.size() != 1) throw new SupabaseCaller.UpstreamFailure();
        return rows;
    }

    public List<Map<String, Object>> update(String authorization, String kind, UUID id, Map<String, Object> input) {
        requireAdmin(authorization);
        String table = table(kind);
        if (id == null) throw new IllegalArgumentException();
        var content = CatalogContent.validate(kind, input, false);
        var rows = data.write(authorization, HttpMethod.PATCH, table, Map.of("id", "eq." + id), content);
        if (rows.isEmpty()) throw new NotFound();
        return rows;
    }

    public List<Map<String, Object>> setVisibility(String authorization, String kind, UUID id, boolean visible) {
        requireAdmin(authorization);
        String table = table(kind);
        if (id == null) throw new IllegalArgumentException();
        var filters = Map.of("id", "eq." + id);
        var existing = data.read(authorization, table, "id,published_at", filters, "id.asc");
        if (existing.isEmpty()) throw new NotFound();
        Map<String, Object> changes = new LinkedHashMap<>();
        changes.put("is_public", visible);
        if (visible && existing.getFirst().get("published_at") == null) {
            changes.put("published_at", Instant.now().toString());
        }
        var updated = data.write(authorization, HttpMethod.PATCH, table, filters, changes);
        if (updated.isEmpty()) throw new NotFound();
        return updated;
    }

    private void requireAdmin(String authorization) {
        caller.requireActiveUser(authorization);
        if (!caller.isAdmin(authorization)) throw new AdminRequired();
    }

    private static String table(String kind) {
        if (kind == null) throw new IllegalArgumentException();
        return switch (kind) {
            case "restaurant" -> "restaurants";
            case "dish" -> "dishes";
            case "article" -> "articles";
            case "editorial_selection" -> "editorial_selections";
            default -> throw new IllegalArgumentException();
        };
    }

    private static String columns(String kind) {
        return switch (kind) {
            case "restaurant" -> "id,slug,name_vi,name_en,description_vi,description_en,address,map_url,latitude,longitude,is_public,published_at,image_key";
            case "dish" -> "id,restaurant_id,name_vi,name_en,description_vi,description_en,price_vnd,is_public,published_at,image_key";
            case "article" -> "id,slug,title_vi,title_en,body_vi,body_en,is_public,published_at,image_key";
            case "editorial_selection" -> "id,slug,title_vi,title_en,description_vi,description_en,sort_order,is_public,published_at,image_key";
            default -> throw new IllegalArgumentException();
        };
    }

    public static final class AdminRequired extends RuntimeException {}
    public static final class NotFound extends RuntimeException {}
}
