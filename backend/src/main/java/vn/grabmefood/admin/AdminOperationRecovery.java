package vn.grabmefood.admin;

import java.util.*;
import vn.grabmefood.collection.*;

/** Operator-only service, not a controller. Never sends or replays Auth commands. */
public final class AdminOperationRecovery {
    public record Preview(String domain,UUID id,String action,String status,boolean executorPresent,boolean dbApplied) {}
    private final UserDataApi server;
    private final String authorization;
    private final SupabaseCatalogStorage storage;
    public AdminOperationRecovery(UserDataApi server,String authorization,SupabaseCatalogStorage storage) {
        if(authorization==null || authorization.isBlank() || storage==null) throw new IllegalArgumentException();
        this.server=server; this.authorization=authorization; this.storage=storage;
    }
    public Preview preview(String domain,UUID request) { return safe(domain,request,inspect(domain,request)); }
    public Preview confirm(String domain,UUID request,boolean executorQuiescent) {
        if(!executorQuiescent) throw new IllegalArgumentException("Executor quiescence attestation required");
        Map<?,?> inspected=inspect(domain,request);
        Preview preview=safe(domain,request,inspected);
        if(Set.of("complete","cancelled").contains(preview.status())) return preview;
        UUID token=id(inspected.get("execution_token"));
        var args=Map.<String,Object>of("p_request_id",request,"p_execution_token",token);
        if("catalog".equals(domain)) {
            Map<?,?> applied=map(server.rpc(authorization,"apply_catalog_operation",args));
            safe(domain,request,applied);
            if(!Boolean.TRUE.equals(applied.get("db_applied"))) throw new SupabaseCaller.UpstreamFailure();
            List<String> before=keys(inspected.get("cleanup_keys")), after=keys(applied.get("cleanup_keys"));
            if(!new HashSet<>(before).containsAll(after)) throw new SupabaseCaller.UpstreamFailure();
            storage.removeCatalogAssets(after);
            if("publish".equals(preview.action())) {
                storage.removeStaging(id(inspected.get("actor_id")),id(inspected.get("upload_id")),
                    (String)inspected.get("extension"));
            }
        } else if("delete".equals(preview.action())) {
            storage.confirmCleanup(id(inspected.get("target_id")));
        }
        var result=map(server.rpc(authorization,"recover_admin_operation",Map.of(
            "p_domain",domain,"p_request_id",request,"p_execution_token",token,"p_executor_quiescent",true)));
        if(!request.equals(id(result.get("id"))) || !"complete".equals(result.get("status")))
            throw new SupabaseCaller.UpstreamFailure();
        return new Preview(domain,request,preview.action(),"complete",true,true);
    }
    public Preview cancelCatalog(UUID request,boolean executorQuiescent) {
        if(!executorQuiescent) throw new IllegalArgumentException("Executor quiescence attestation required");
        Map<?,?> inspected=inspect("catalog",request);
        Preview preview=safe("catalog",request,inspected);
        if("cancelled".equals(preview.status())) return preview;
        if(preview.dbApplied() || "complete".equals(preview.status())) throw new SupabaseCaller.UpstreamFailure();
        if(inspected.get("execution_token")==null) {
            inspected=map(server.rpc(authorization,"claim_catalog_operation",Map.of("p_request_id",request)));
            safe("catalog",request,inspected);
        }
        UUID token=id(inspected.get("execution_token"));
        var args=Map.<String,Object>of("p_request_id",request,"p_execution_token",token,"p_executor_quiescent",true);
        Map<?,?> prepared=map(server.rpc(authorization,"prepare_catalog_cancellation",args));
        safe("catalog",request,prepared);
        storage.removeCatalogAssets(keys(prepared.get("cancel_cleanup_keys")));
        if("publish".equals(preview.action()))
            storage.removeStaging(id(inspected.get("actor_id")),id(inspected.get("upload_id")),(String)inspected.get("extension"));
        Map<?,?> result=map(server.rpc(authorization,"finish_catalog_cancellation",args));
        if(!request.equals(id(result.get("id"))) || !"cancelled".equals(result.get("status")))
            throw new SupabaseCaller.UpstreamFailure();
        return new Preview("catalog",request,preview.action(),"cancelled",true,false);
    }
    private Map<?,?> inspect(String domain,UUID request) {
        if(request==null || domain==null || !Set.of("account","catalog").contains(domain)) throw new IllegalArgumentException();
        return map(server.rpc(authorization,"inspect_admin_operation",Map.of("p_domain",domain,"p_request_id",request)));
    }
    private static Preview safe(String domain,UUID request,Map<?,?> row) {
        try {
            String action=(String)row.get("action"), status=(String)row.get("status");
            if(!request.equals(id(row.get("id"))) || !("catalog".equals(domain)
                ? Set.of("pending","partial","complete","cancelled"):Set.of("pending","partial","complete")).contains(status)
                || !("catalog".equals(domain)?Set.of("publish","delete"):Set.of("lock","unlock","delete")).contains(action))
                throw new IllegalArgumentException();
            return new Preview(domain,request,action,status,row.get("execution_token")!=null,Boolean.TRUE.equals(row.get("db_applied")));
        } catch(RuntimeException e) { throw new SupabaseCaller.UpstreamFailure(); }
    }
    private static UUID id(Object v) {
        try { return UUID.fromString((String)v); }
        catch(RuntimeException e) { throw new SupabaseCaller.UpstreamFailure(); }
    }
    private static Map<?,?> map(Object v) {
        if(v instanceof List<?> list && list.size()==1) v=list.getFirst();
        if(!(v instanceof Map<?,?> m)) throw new SupabaseCaller.UpstreamFailure();
        return m;
    }
    private static List<String> keys(Object v) {
        if(!(v instanceof List<?> list) || list.size()>100_000) throw new SupabaseCaller.UpstreamFailure();
        var keys=new ArrayList<String>();
        for(Object item:list) {
            if(!(item instanceof String key) || !key.matches("catalog/[0-9a-f-]{36}\\.(png|jpg)"))
                throw new SupabaseCaller.UpstreamFailure();
            keys.add(key);
        }
        return keys;
    }
}
