package vn.grabmefood.admin;

import java.time.Duration;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.*;
import vn.grabmefood.collection.*;

@RestController
public final class AccountLifecycleController {
    private final AccountLifecycleService service;

    @Autowired
    public AccountLifecycleController(@Value("${GMF_SUPABASE_URL:}") String url,
                                       @Value("${GMF_SUPABASE_PUBLISHABLE_KEY:}") String publicKey,
                                       @Value("${GMF_SUPABASE_SECRET_KEY:}") String serverKey,
                                       @Value("${GMF_ACCOUNT_BAN_DURATION:}") String banDuration,
                                       @Value("${GMF_STORAGE_STAGING_BUCKET:}") String stagingBucket,
                                       @Value("${GMF_STORAGE_PUBLIC_BUCKET:}") String publicBucket) {
        this(url.isBlank() || publicKey.isBlank() || serverKey.isBlank() || banDuration.isBlank() ? null :
            new AccountLifecycleService(new SupabaseCaller(url, publicKey), new UserDataApi(url, publicKey),
                new UserDataApi(url, serverKey), "Bearer " + serverKey, new SupabaseAuthAdmin(url, serverKey),
                Duration.parse(banDuration), stagingBucket.isBlank() || publicBucket.isBlank() ? null :
                    new SupabaseCatalogStorage(url, publicKey, serverKey, stagingBucket, publicBucket)));
        // No implicit bucket defaults: missing configuration still disables delete.
    }

    AccountLifecycleController(String url, String publicKey, String serverKey, String banDuration) {
        this(url, publicKey, serverKey, banDuration, "", "");
    }

    AccountLifecycleController(AccountLifecycleService service) { this.service = service; }
    public record Command(UUID requestId, String action) {}

    @PostMapping("/api/admin/accounts/{id}/operations")
    public ResponseEntity<?> execute(@RequestHeader(value = "Authorization", required = false) String auth,
                                      @PathVariable UUID id, @RequestBody Command input) {
        configured(auth);
        if (input == null || input.requestId() == null || input.action() == null) throw new IllegalArgumentException();
        var operation = service.execute(auth, input.requestId(), id, input.action());
        return ResponseEntity.status("complete".equals(operation.status()) ? HttpStatus.OK : HttpStatus.ACCEPTED)
            .cacheControl(CacheControl.noStore()).body(operation);
    }

    @GetMapping("/api/admin/account-operations/{id}")
    public ResponseEntity<?> get(@RequestHeader(value = "Authorization", required = false) String auth,
                                  @PathVariable UUID id) {
        configured(auth);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.get(auth, id));
    }

    private void configured(String auth) {
        if (auth == null) throw new SupabaseCaller.AccessDenied();
        if (service == null) throw new SupabaseCaller.UpstreamFailure();
    }

    @ExceptionHandler(SupabaseCaller.AccessDenied.class)
    ResponseEntity<?> denied() { return error(HttpStatus.UNAUTHORIZED, "access_denied"); }
    @ExceptionHandler(CatalogAdminService.AdminRequired.class)
    ResponseEntity<?> adminOnly() { return error(HttpStatus.FORBIDDEN, "admin_required"); }
    @ExceptionHandler(CollectionService.Conflict.class)
    ResponseEntity<?> conflict() { return error(HttpStatus.CONFLICT, "conflict"); }
    @ExceptionHandler(SupabaseCaller.UpstreamFailure.class)
    ResponseEntity<?> upstream() { return error(HttpStatus.SERVICE_UNAVAILABLE, "upstream_unavailable"); }
    @ExceptionHandler(AccountLifecycleService.Unconfirmed.class)
    ResponseEntity<?> unconfirmed() { return error(HttpStatus.SERVICE_UNAVAILABLE, "operation_unconfirmed"); }
    @ExceptionHandler({IllegalArgumentException.class, HttpMessageNotReadableException.class})
    ResponseEntity<?> invalid() { return error(HttpStatus.BAD_REQUEST, "invalid_request"); }
    private static ResponseEntity<?> error(HttpStatus status, String code) {
        return ResponseEntity.status(status).cacheControl(CacheControl.noStore()).body(Map.of("error", code));
    }
}
