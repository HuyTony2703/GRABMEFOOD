package vn.grabmefood.admin;

import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.*;
import vn.grabmefood.collection.SupabaseCaller;
import vn.grabmefood.collection.UserDataApi;

@RestController
@RequestMapping("/api/admin/catalog")
public final class CatalogAdminController {
    private final CatalogAdminService service;

    @Autowired
    public CatalogAdminController(@Value("${GMF_SUPABASE_URL:}") String url,
                                  @Value("${GMF_SUPABASE_PUBLISHABLE_KEY:}") String key) {
        this(url.isBlank() || key.isBlank() ? null :
            new CatalogAdminService(new SupabaseCaller(url, key), new UserDataApi(url, key)));
    }

    CatalogAdminController(CatalogAdminService service) { this.service = service; }

    public record Visibility(Boolean visible) {}

    @PostMapping("/{kind}")
    public ResponseEntity<?> create(@RequestHeader(value = "Authorization", required = false) String auth,
                                     @PathVariable String kind, @RequestBody Map<String, Object> input) {
        configured(auth);
        return ResponseEntity.status(HttpStatus.CREATED).cacheControl(CacheControl.noStore())
            .body(service.create(auth, kind, input));
    }

    @PatchMapping("/{kind}/{id}")
    public ResponseEntity<?> update(@RequestHeader(value = "Authorization", required = false) String auth,
                                     @PathVariable String kind, @PathVariable UUID id,
                                     @RequestBody Map<String, Object> input) {
        configured(auth);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
            .body(service.update(auth, kind, id, input));
    }

    @GetMapping("/{kind}")
    public ResponseEntity<?> list(@RequestHeader(value = "Authorization", required = false) String auth,
                                   @PathVariable String kind) {
        configured(auth);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.list(auth, kind));
    }

    @PatchMapping("/{kind}/{id}/visibility")
    public ResponseEntity<?> visibility(@RequestHeader(value = "Authorization", required = false) String auth,
                                         @PathVariable String kind, @PathVariable UUID id,
                                         @RequestBody Visibility input) {
        configured(auth);
        if (input == null || input.visible() == null) throw new IllegalArgumentException();
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
            .body(service.setVisibility(auth, kind, id, input.visible()));
    }

    private void configured(String auth) {
        if (auth == null) throw new SupabaseCaller.AccessDenied();
        if (service == null) throw new SupabaseCaller.UpstreamFailure();
    }

    @ExceptionHandler(SupabaseCaller.AccessDenied.class)
    ResponseEntity<?> denied() { return error(HttpStatus.UNAUTHORIZED, "access_denied"); }

    @ExceptionHandler(CatalogAdminService.AdminRequired.class)
    ResponseEntity<?> adminOnly() { return error(HttpStatus.FORBIDDEN, "admin_required"); }

    @ExceptionHandler(CatalogAdminService.NotFound.class)
    ResponseEntity<?> missing() { return error(HttpStatus.NOT_FOUND, "not_found"); }

    @ExceptionHandler(vn.grabmefood.collection.CollectionService.Conflict.class)
    ResponseEntity<?> conflict() { return error(HttpStatus.CONFLICT, "conflict"); }

    @ExceptionHandler(SupabaseCaller.UpstreamFailure.class)
    ResponseEntity<?> upstream() { return error(HttpStatus.SERVICE_UNAVAILABLE, "upstream_unavailable"); }

    @ExceptionHandler({IllegalArgumentException.class, HttpMessageNotReadableException.class})
    ResponseEntity<?> invalid() { return error(HttpStatus.BAD_REQUEST, "invalid_request"); }

    private static ResponseEntity<?> error(HttpStatus status, String code) {
        return ResponseEntity.status(status).cacheControl(CacheControl.noStore()).body(Map.of("error", code));
    }
}
