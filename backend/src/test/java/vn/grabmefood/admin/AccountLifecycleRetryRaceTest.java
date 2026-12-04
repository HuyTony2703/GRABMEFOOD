package vn.grabmefood.admin;

import java.time.Duration;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.*;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import vn.grabmefood.collection.*;

class AccountLifecycleRetryRaceTest {
    @Test void staleRetryCannotRebanAfterACompletedUnlock() throws Exception {
        UUID actor = UUID.fromString("00000000-0000-0000-0000-000000000001");
        UUID target = UUID.fromString("00000000-0000-0000-0000-000000000003");
        UUID lock = UUID.fromString("00000000-0000-0000-0000-000000000007");
        UUID unlock = UUID.fromString("00000000-0000-0000-0000-000000000008");
        var caller = mock(SupabaseCaller.class);
        var userData = mock(UserDataApi.class);
        var serverData = mock(UserDataApi.class);
        var auth = mock(SupabaseAuthAdmin.class);
        var statuses = new ConcurrentHashMap<UUID, String>();
        var ready = new CountDownLatch(1);
        var resume = new CountDownLatch(1);
        var checks = new AtomicInteger();
        var banned = new AtomicBoolean();
        when(caller.requireActiveUser(anyString())).thenAnswer(call -> {
            if (Thread.currentThread().getName().equals("stale-retry") && checks.incrementAndGet() == 2) {
                ready.countDown();
                if (!resume.await(10, TimeUnit.SECONDS)) throw new AssertionError("Barrier timeout");
            }
            return actor;
        });
        when(caller.isAdmin(anyString())).thenReturn(true);
        java.util.function.Function<UUID, Map<String, Object>> receipt = id -> {
            var row = new HashMap<String, Object>();
            row.put("id", id.toString()); row.put("actor_id", actor.toString());
            row.put("target_id", target.toString()); row.put("action", id.equals(lock) ? "lock" : "unlock");
            String status = statuses.getOrDefault(id, "pending");
            row.put("status", status); row.put("execution_token", id.toString());
            row.put("completed_at", status.equals("complete") ? "2026-12-03T00:00:00Z" : null);
            return row;
        };
        when(userData.rpc(anyString(), eq("begin_account_operation"), anyMap()))
            .thenAnswer(call -> receipt.apply((UUID) ((Map<?, ?>) call.getArgument(2)).get("p_request_id")));
        when(serverData.rpc(anyString(), anyString(), anyMap())).thenAnswer(call -> {
            UUID id = (UUID) ((Map<?, ?>) call.getArgument(2)).get("p_request_id");
            String function = call.getArgument(1);
            if (function.equals("complete_account_operation")) statuses.put(id, "complete");
            if (function.equals("fail_account_operation")) statuses.put(id, "partial");
            return receipt.apply(id);
        });
        doAnswer(call -> { banned.set(true); return null; }).when(auth).ban(eq(target), any());
        doAnswer(call -> { banned.set(false); return null; }).when(auth).unban(target);
        var service = new AccountLifecycleService(caller, userData, serverData, "Bearer server",
            auth, Duration.ofDays(1), null);
        try (var executor = Executors.newSingleThreadExecutor(r -> new Thread(r, "stale-retry"))) {
            Future<?> stale = executor.submit(() -> service.execute("Bearer caller", lock, target, "lock"));
            try {
                assertTrue(ready.await(5, TimeUnit.SECONDS), "Stale retry reached reservation barrier");
                service.execute("Bearer caller", lock, target, "lock");
                service.execute("Bearer caller", unlock, target, "unlock");
                assertFalse(banned.get());
            } finally { resume.countDown(); }
            stale.get(5, TimeUnit.SECONDS);
            assertFalse(banned.get(), "A stale completed lock retry must not undo the newer unlock");
        }
    }
}
