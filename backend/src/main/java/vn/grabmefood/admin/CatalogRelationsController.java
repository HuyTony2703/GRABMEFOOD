package vn.grabmefood.admin;

import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.*;
import vn.grabmefood.collection.*;

@RestController
@RequestMapping("/api/admin/catalog")
public final class CatalogRelationsController {
    private final CatalogRelationsService service;

    @Autowired
    public CatalogRelationsController(@Value("${GMF_SUPABASE_URL:}") String url,
                                       @Value("${GMF_SUPABASE_PUBLISHABLE_KEY:}") String key) {
        this(url.isBlank() || key.isBlank() ? null :
            new CatalogRelationsService(new SupabaseCaller(url, key), new UserDataApi(url, key)));
    }
    CatalogRelationsController(CatalogRelationsService service) { this.service = service; }

    public record AreaLink(UUID areaId) {}
    public record SelectionItem(String itemKind, UUID itemId, Integer position) {}

    @GetMapping("/areas")
    public ResponseEntity<?> areas(@RequestHeader(value = "Authorization", required = false) String auth) {
        configured(auth);
        return ok(service.areas(auth));
    }

    @GetMapping("/restaurant/{id}/areas")
    public ResponseEntity<?> restaurantAreas(@RequestHeader(value = "Authorization", required = false) String auth,
                                             @PathVariable UUID id) {
        configured(auth);
        return ok(service.restaurantAreas(auth, id));
    }

    @PostMapping("/restaurant/{id}/areas")
    public ResponseEntity<?> addArea(@RequestHeader(value = "Authorization", required = false) String auth,
                                     @PathVariable UUID id, @RequestBody AreaLink input) {
        configured(auth);
        if (input == null || input.areaId() == null) throw new IllegalArgumentException();
        return created(service.addArea(auth, id, input.areaId()));
    }

    @DeleteMapping("/restaurant/{id}/areas/{areaId}")
    public ResponseEntity<?> removeArea(@RequestHeader(value = "Authorization", required = false) String auth,
                                        @PathVariable UUID id, @PathVariable UUID areaId) {
        configured(auth);
        service.removeArea(auth, id, areaId);
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
    }

    @GetMapping("/editorial_selection/{id}/items")
    public ResponseEntity<?> selectionItems(@RequestHeader(value = "Authorization", required = false) String auth,
                                             @PathVariable UUID id) {
        configured(auth);
        return ok(service.selectionItems(auth, id));
    }

    @PostMapping("/editorial_selection/{id}/items")
    public ResponseEntity<?> addItem(@RequestHeader(value = "Authorization", required = false) String auth,
                                     @PathVariable UUID id, @RequestBody SelectionItem input) {
        configured(auth);
        if (input == null || input.itemId() == null || input.itemKind() == null) throw new IllegalArgumentException();
        return created(service.addSelectionItem(auth, id, input.itemKind(), input.itemId(),
            input.position() == null ? 0 : input.position()));
    }

    @DeleteMapping("/editorial_selection/{id}/items/{kind}/{itemId}")
    public ResponseEntity<?> removeItem(@RequestHeader(value = "Authorization", required = false) String auth,
                                        @PathVariable UUID id, @PathVariable String kind, @PathVariable UUID itemId) {
        configured(auth);
        service.removeSelectionItem(auth, id, kind, itemId);
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
    }
    @PatchMapping("/editorial_selection/{id}/items/{kind}/{itemId}")
    public ResponseEntity<?> position(@RequestHeader(value="Authorization",required=false) String auth,
        @PathVariable UUID id,@PathVariable String kind,@PathVariable UUID itemId,@RequestBody Map<String,Object> input) {
        configured(auth);
        if(input==null || input.size()!=1 || !(input.get("position") instanceof Number value)
            || !(value instanceof Integer || value instanceof Long) || value.longValue()<Integer.MIN_VALUE
            || value.longValue()>Integer.MAX_VALUE) throw new IllegalArgumentException();
        return ok(service.setSelectionPosition(auth,id,kind,itemId,value.intValue()));
    }

    private void configured(String auth) {
        if (auth == null) throw new SupabaseCaller.AccessDenied();
        if (service == null) throw new SupabaseCaller.UpstreamFailure();
    }
    private static ResponseEntity<?> ok(Object body) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
    }
    private static ResponseEntity<?> created(Object body) {
        return ResponseEntity.status(HttpStatus.CREATED).cacheControl(CacheControl.noStore()).body(body);
    }

    @ExceptionHandler(SupabaseCaller.AccessDenied.class)
    ResponseEntity<?> denied() { return error(HttpStatus.UNAUTHORIZED, "access_denied"); }
    @ExceptionHandler(CatalogAdminService.AdminRequired.class)
    ResponseEntity<?> adminOnly() { return error(HttpStatus.FORBIDDEN, "admin_required"); }
    @ExceptionHandler(CatalogAdminService.NotFound.class)
    ResponseEntity<?> missing() { return error(HttpStatus.NOT_FOUND, "not_found"); }
    @ExceptionHandler(CollectionService.Conflict.class)
    ResponseEntity<?> conflict() { return error(HttpStatus.CONFLICT, "conflict"); }
    @ExceptionHandler(SupabaseCaller.UpstreamFailure.class)
    ResponseEntity<?> upstream() { return error(HttpStatus.SERVICE_UNAVAILABLE, "upstream_unavailable"); }
    @ExceptionHandler({IllegalArgumentException.class, HttpMessageNotReadableException.class})
    ResponseEntity<?> invalid() { return error(HttpStatus.BAD_REQUEST, "invalid_request"); }
    private static ResponseEntity<?> error(HttpStatus status, String code) {
        return ResponseEntity.status(status).cacheControl(CacheControl.noStore()).body(Map.of("error", code));
    }
}
