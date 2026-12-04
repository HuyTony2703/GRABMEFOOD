package vn.grabmefood.admin;

import java.util.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.*;
import vn.grabmefood.collection.*;

@RestController
public final class CatalogLifecycleController {
    private final CatalogLifecycleService service;
    @Autowired
    public CatalogLifecycleController(@Value("${GMF_SUPABASE_URL:}") String url,
        @Value("${GMF_SUPABASE_PUBLISHABLE_KEY:}") String key,
        @Value("${GMF_SUPABASE_SECRET_KEY:}") String serverKey,
        @Value("${GMF_STORAGE_STAGING_BUCKET:}") String staging,
        @Value("${GMF_STORAGE_PUBLIC_BUCKET:}") String published) {
        // Draft SQL/policies have explicit names. No implicit creation or defaults.
        this(url.isBlank() || key.isBlank() || serverKey.isBlank() || !"gmf-staging".equals(staging)
            || !"gmf-public".equals(published) ? null :
            new CatalogLifecycleService(new SupabaseCaller(url,key),new UserDataApi(url,key),new UserDataApi(url,serverKey),
                "Bearer "+serverKey,new SupabaseCatalogStorage(url,key,serverKey,staging,published)));
    }
    CatalogLifecycleController(CatalogLifecycleService service) { this.service=service; }
    public record Command(UUID requestId,String action,UUID uploadId,String extension) {}
    @PostMapping("/api/admin/catalog/{kind}/{id}/operations")
    public ResponseEntity<?> execute(@RequestHeader(value="Authorization",required=false) String auth,
        @PathVariable String kind,@PathVariable UUID id,@RequestBody Command input) {
        configured(auth);
        if(input==null || input.requestId()==null || input.action()==null) throw new IllegalArgumentException();
        var result=service.execute(auth,input.requestId(),kind,id,input.action(),input.uploadId(),input.extension());
        return ResponseEntity.status(Set.of("complete","cancelled").contains(result.status())?HttpStatus.OK:HttpStatus.ACCEPTED)
            .cacheControl(CacheControl.noStore()).body(result);
    }
    @GetMapping("/api/admin/catalog-operations/{id}")
    public ResponseEntity<?> get(@RequestHeader(value="Authorization",required=false) String auth,@PathVariable UUID id) {
        configured(auth);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.get(auth,id));
    }
    private void configured(String auth) {
        if(auth==null) throw new SupabaseCaller.AccessDenied();
        if(service==null) throw new SupabaseCaller.UpstreamFailure();
    }
    @ExceptionHandler(SupabaseCaller.AccessDenied.class)
    ResponseEntity<?> denied() { return error(HttpStatus.UNAUTHORIZED,"access_denied"); }
    @ExceptionHandler(CatalogAdminService.AdminRequired.class)
    ResponseEntity<?> adminOnly() { return error(HttpStatus.FORBIDDEN,"admin_required"); }
    @ExceptionHandler(CollectionService.Conflict.class)
    ResponseEntity<?> conflict() { return error(HttpStatus.CONFLICT,"conflict"); }
    @ExceptionHandler({SupabaseCaller.UpstreamFailure.class,CatalogLifecycleService.Unconfirmed.class})
    ResponseEntity<?> upstream() { return error(HttpStatus.SERVICE_UNAVAILABLE,"operation_unconfirmed"); }
    @ExceptionHandler({IllegalArgumentException.class,HttpMessageNotReadableException.class})
    ResponseEntity<?> invalid() { return error(HttpStatus.BAD_REQUEST,"invalid_request"); }
    private static ResponseEntity<?> error(HttpStatus status,String code) {
        return ResponseEntity.status(status).cacheControl(CacheControl.noStore()).body(Map.of("error",code));
    }
}
