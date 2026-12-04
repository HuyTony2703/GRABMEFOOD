package vn.grabmefood.admin;

import java.time.Duration;
import java.util.*;
import vn.grabmefood.collection.*;

/** Auth and DB do not share a transaction: receipts are the completion authority. */
public final class AccountLifecycleService {
    @FunctionalInterface
    public interface DeletionCleanup {
        /** Must be retry-safe and confirm Storage/data cleanup before returning. */
        void confirmCleanup(UUID target);
    }
    public record Operation(UUID id, UUID targetId, String action, String status, String completedAt) {}

    private final SupabaseCaller caller;
    private final UserDataApi userData, privilegedData;
    private final String serverAuthorization;
    private final SupabaseAuthAdmin authAdmin;
    private final Duration banDuration;
    private final DeletionCleanup deletionCleanup;

    public AccountLifecycleService(SupabaseCaller caller, UserDataApi userData, UserDataApi privilegedData,
                                    String serverAuthorization, SupabaseAuthAdmin authAdmin,
                                    Duration banDuration, DeletionCleanup deletionCleanup) {
        if (banDuration == null || banDuration.isZero() || banDuration.isNegative() || banDuration.getNano() != 0
            || banDuration.getSeconds() > Long.MAX_VALUE / 1_000_000_000L
            || serverAuthorization == null || serverAuthorization.isBlank()) throw new IllegalArgumentException();
        this.caller = caller; this.userData = userData; this.privilegedData = privilegedData;
        this.serverAuthorization = serverAuthorization; this.authAdmin = authAdmin;
        this.banDuration = banDuration; this.deletionCleanup = deletionCleanup;
    }

    public Operation execute(String authorization, UUID requestId, UUID target, String action) {
        UUID actor = requireAdmin(authorization);
        if (requestId == null || target == null || action == null
            || !Set.of("lock", "unlock", "delete").contains(action)) throw new IllegalArgumentException();
        if (actor.equals(target)) throw new CatalogAdminService.AdminRequired();
        if ("delete".equals(action) && deletionCleanup == null) throw new SupabaseCaller.UpstreamFailure();
        Operation reserved = receipt(userData.rpc(authorization, "begin_account_operation",
            Map.of("p_request_id", requestId, "p_target", target, "p_action", action)), actor, requestId, target, action);
        if ("complete".equals(reserved.status())) return reserved;

        requireAdmin(authorization);
        Object claim = privilegedData.rpc(serverAuthorization, "claim_account_operation",
            Map.of("p_request_id", requestId));
        Operation claimed = receipt(claim, actor, requestId, target, action);
        if ("complete".equals(claimed.status())) return claimed;
        UUID executionToken;
        try { executionToken = UUID.fromString((String) row(claim).get("execution_token")); }
        catch (RuntimeException e) { throw new SupabaseCaller.UpstreamFailure(); }
        try {
            switch (action) {
                case "lock" -> authAdmin.ban(target, banDuration);
                case "unlock" -> authAdmin.unban(target);
                case "delete" -> {
                    deletionCleanup.confirmCleanup(target);
                    try { authAdmin.delete(target); }
                    catch (SupabaseAuthAdmin.UserNotFound alreadyAbsent) {
                        // A previous request may have succeeded then timed out.
                        // Only the server RPC below may confirm actual completion.
                    }
                }
                default -> throw new IllegalArgumentException();
            }
            Operation completed = receipt(privilegedData.rpc(serverAuthorization, "complete_account_operation",
                Map.of("p_request_id", requestId, "p_execution_token", executionToken)), actor, requestId, target, action);
            if (!"complete".equals(completed.status())) throw new SupabaseCaller.UpstreamFailure();
            return completed;
        } catch (RuntimeException failure) {
            try {
                // Do not fabricate partial if this write/read is also unconfirmed.
                return receipt(privilegedData.rpc(serverAuthorization, "fail_account_operation",
                    Map.of("p_request_id", requestId, "p_execution_token", executionToken)), actor, requestId, target, action);
            } catch (RuntimeException receiptFailure) {
                throw new Unconfirmed();
            }
        }
    }

    public Operation get(String authorization, UUID requestId) {
        UUID actor = requireAdmin(authorization);
        if (requestId == null) throw new IllegalArgumentException();
        return receipt(userData.rpc(authorization, "get_account_operation", Map.of("p_request_id", requestId)),
            actor, requestId, null, null);
    }

    private UUID requireAdmin(String authorization) {
        UUID actor = caller.requireActiveUser(authorization);
        if (!caller.isAdmin(authorization)) throw new CatalogAdminService.AdminRequired();
        return actor;
    }

    private static Operation receipt(Object value, UUID actor, UUID requestId, UUID target, String action) {
        Map<?, ?> row = row(value);
        try {
            UUID id = UUID.fromString((String) row.get("id"));
            UUID owner = UUID.fromString((String) row.get("actor_id"));
            UUID actualTarget = UUID.fromString((String) row.get("target_id"));
            String actualAction = (String) row.get("action"), status = (String) row.get("status");
            String completedAt = (String) row.get("completed_at");
            if (!requestId.equals(id) || !actor.equals(owner) || (target != null && !target.equals(actualTarget))
                || (action != null && !action.equals(actualAction))
                || !Set.of("lock", "unlock", "delete").contains(actualAction)
                || !Set.of("pending", "partial", "complete").contains(status)
                || ("complete".equals(status) != (completedAt != null))) throw new IllegalArgumentException();
            return new Operation(id, actualTarget, actualAction, status, completedAt);
        } catch (RuntimeException e) { throw new SupabaseCaller.UpstreamFailure(); }
    }

    private static Map<?, ?> row(Object value) {
        if (value instanceof List<?> list && list.size() == 1) value = list.getFirst();
        if (!(value instanceof Map<?, ?> result)) throw new SupabaseCaller.UpstreamFailure();
        return result;
    }

    public static final class Unconfirmed extends RuntimeException {
        public Unconfirmed() { super("Account operation outcome unconfirmed"); }
    }
}
