package vn.grabmefood.admin;

import java.util.*;
import org.springframework.http.HttpMethod;
import vn.grabmefood.collection.SupabaseCaller;
import vn.grabmefood.collection.UserDataApi;

/** Individual membership writes, never a non-transactional replace-all. */
public final class CatalogRelationsService {
    private final SupabaseCaller caller;
    private final UserDataApi data;

    public CatalogRelationsService(SupabaseCaller caller, UserDataApi data) {
        this.caller = caller; this.data = data;
    }

    public List<Map<String, Object>> areas(String auth) {
        requireAdmin(auth);
        return data.read(auth, "areas", "id,slug,name_vi,name_en,sort_order", Map.of(), "sort_order.asc,id.asc");
    }

    public List<Map<String, Object>> restaurantAreas(String auth, UUID restaurant) {
        requireAdmin(auth);
        requireTarget(auth, "restaurants", restaurant);
        return data.read(auth, "restaurant_areas", "restaurant_id,area_id",
            Map.of("restaurant_id", eq(restaurant)), "area_id.asc");
    }

    public List<Map<String, Object>> addArea(String auth, UUID restaurant, UUID area) {
        requireAdmin(auth);
        requireTarget(auth, "restaurants", restaurant);
        requireTarget(auth, "areas", area);
        return insert(auth, "restaurant_areas", Map.of("restaurant_id", restaurant, "area_id", area));
    }

    public void removeArea(String auth, UUID restaurant, UUID area) {
        requireAdmin(auth);
        remove(auth, "restaurant_areas", Map.of("restaurant_id", eq(restaurant), "area_id", eq(area)));
    }

    public List<Map<String, Object>> selectionItems(String auth, UUID selection) {
        requireAdmin(auth);
        requireTarget(auth, "editorial_selections", selection);
        return data.read(auth, "selection_items", "selection_id,item_kind,item_id,position",
            Map.of("selection_id", eq(selection)), "position.asc,item_kind.asc,item_id.asc");
    }

    public List<Map<String, Object>> addSelectionItem(String auth, UUID selection, String kind, UUID item, int position) {
        requireAdmin(auth);
        String table = targetTable(kind);
        requireTarget(auth, "editorial_selections", selection);
        requireTarget(auth, table, item);
        return insert(auth, "selection_items", Map.of("selection_id", selection, "item_kind", kind,
            "item_id", item, "position", position));
    }

    public void removeSelectionItem(String auth, UUID selection, String kind, UUID item) {
        requireAdmin(auth);
        targetTable(kind);
        remove(auth, "selection_items", Map.of("selection_id", eq(selection),
            "item_kind", "eq." + kind, "item_id", eq(item)));
    }
    public List<Map<String,Object>> setSelectionPosition(String auth, UUID selection, String kind, UUID item, int position) {
        requireAdmin(auth);
        targetTable(kind);
        var rows=data.write(auth,HttpMethod.PATCH,"selection_items",Map.of("selection_id",eq(selection),
            "item_kind","eq."+kind,"item_id",eq(item)),Map.of("position",position));
        if(rows.isEmpty()) throw new CatalogAdminService.NotFound();
        if(rows.size()!=1) throw new SupabaseCaller.UpstreamFailure();
        return rows;
    }

    private void requireAdmin(String auth) {
        caller.requireActiveUser(auth);
        if (!caller.isAdmin(auth)) throw new CatalogAdminService.AdminRequired();
    }

    private void requireTarget(String auth, String table, UUID id) {
        if (data.read(auth, table, "id", Map.of("id", eq(id)), "id.asc").isEmpty())
            throw new CatalogAdminService.NotFound();
    }

    private List<Map<String, Object>> insert(String auth, String table, Map<String, Object> body) {
        var rows = data.write(auth, HttpMethod.POST, table, Map.of(), body);
        if (rows.size() != 1) throw new SupabaseCaller.UpstreamFailure();
        return rows;
    }

    private void remove(String auth, String table, Map<String, String> filters) {
        if (data.write(auth, HttpMethod.DELETE, table, filters, null).isEmpty())
            throw new CatalogAdminService.NotFound();
    }

    private static String eq(UUID id) {
        if (id == null) throw new IllegalArgumentException();
        return "eq." + id;
    }

    private static String targetTable(String kind) {
        if ("restaurant".equals(kind)) return "restaurants";
        if ("dish".equals(kind)) return "dishes";
        throw new IllegalArgumentException();
    }
}
