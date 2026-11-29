package vn.grabmefood.community;

import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.*;
import vn.grabmefood.collection.SupabaseCaller;
import vn.grabmefood.collection.UserDataApi;

@RestController
public final class NotificationController {
    private final NotificationService service;

    @Autowired
    public NotificationController(@Value("${GMF_SUPABASE_URL:}") String url,
                                  @Value("${GMF_SUPABASE_PUBLISHABLE_KEY:}") String key) {
        this(url.isBlank() || key.isBlank() ? null :
            new NotificationService(new SupabaseCaller(url, key), new UserDataApi(url, key)));
    }

    NotificationController(NotificationService service) { this.service = service; }

    public record AdminNotice(UUID recipientId, String messageVi, String messageEn) {}

    @GetMapping("/api/notifications")
    public ResponseEntity<?> list(@RequestHeader(value = "Authorization", required = false) String authorization) {
        if (authorization == null) throw new SupabaseCaller.AccessDenied();
        if (service == null) throw new SupabaseCaller.UpstreamFailure();
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
            .body(service.list(authorization));
    }

    @PatchMapping("/api/notifications/{id}/read")
    public ResponseEntity<?> markRead(@RequestHeader(value = "Authorization", required = false) String authorization,
                                      @PathVariable UUID id) {
        if (authorization == null) throw new SupabaseCaller.AccessDenied();
        if (service == null) throw new SupabaseCaller.UpstreamFailure();
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
            .body(service.markRead(authorization, id));
    }

    @PostMapping("/api/notifications/read-all")
    public ResponseEntity<?> markAllRead(@RequestHeader(value = "Authorization", required = false) String authorization) {
        if (authorization == null) throw new SupabaseCaller.AccessDenied();
        if (service == null) throw new SupabaseCaller.UpstreamFailure();
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
            .body(service.markAllRead(authorization));
    }

    @PostMapping("/api/admin/notifications")
    public ResponseEntity<?> send(@RequestHeader(value = "Authorization", required = false) String authorization,
                                  @RequestBody AdminNotice input) {
        if (authorization == null) throw new SupabaseCaller.AccessDenied();
        if (service == null) throw new SupabaseCaller.UpstreamFailure();
        if (input.recipientId() == null) {
            return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(service.adminBroadcast(authorization, input.messageVi(), input.messageEn()));
        }
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
            .body(service.adminSend(authorization, input.recipientId(),
                input.messageVi(), input.messageEn()));
    }

    @ExceptionHandler(SupabaseCaller.AccessDenied.class)
    ResponseEntity<?> denied() { return error(HttpStatus.UNAUTHORIZED, "access_denied"); }

    @ExceptionHandler(SupabaseCaller.UpstreamFailure.class)
    ResponseEntity<?> upstream() { return error(HttpStatus.SERVICE_UNAVAILABLE, "upstream_unavailable"); }

    @ExceptionHandler(NotificationService.AdminRequired.class)
    ResponseEntity<?> adminOnly() { return error(HttpStatus.FORBIDDEN, "admin_required"); }

    @ExceptionHandler({IllegalArgumentException.class, HttpMessageNotReadableException.class})
    ResponseEntity<?> invalid() { return error(HttpStatus.BAD_REQUEST, "invalid_request"); }

    private static ResponseEntity<?> error(HttpStatus status, String code) {
        return ResponseEntity.status(status).cacheControl(CacheControl.noStore())
            .body(java.util.Map.of("error", code));
    }
}
