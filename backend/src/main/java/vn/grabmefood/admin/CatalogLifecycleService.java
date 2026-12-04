package vn.grabmefood.admin;

import java.util.*;
import vn.grabmefood.collection.*;

/** DB receipts are authoritative across Storage/DB failures and process restarts. */
public final class CatalogLifecycleService {
    public record Operation(UUID id,String kind,UUID targetId,String action,String status,String completedAt,String assetKey) {}
    private final SupabaseCaller caller;
    private final UserDataApi user, server;
    private final String serverAuthorization;
    private final SupabaseCatalogStorage storage;
    public CatalogLifecycleService(SupabaseCaller caller,UserDataApi user,UserDataApi server,
                                    String serverAuthorization,SupabaseCatalogStorage storage) {
        if (serverAuthorization==null || serverAuthorization.isBlank() || storage==null) throw new IllegalArgumentException();
        this.caller=caller; this.user=user; this.server=server; this.serverAuthorization=serverAuthorization; this.storage=storage;
    }
    public Operation execute(String auth,UUID request,String kind,UUID target,String action,UUID upload,String extension) {
        UUID actor=requireAdmin(auth);
        if(request==null || target==null || kind==null || !Set.of("restaurant","dish","article","editorial_selection").contains(kind)
            || action==null || !Set.of("publish","delete").contains(action)
            || ("publish".equals(action) && (upload==null || extension==null || !Set.of("png","jpg","jpeg").contains(extension)))
            || ("delete".equals(action) && (upload!=null || extension!=null))) throw new IllegalArgumentException();
        var args=new HashMap<String,Object>();
        args.put("p_request_id",request); args.put("p_kind",kind); args.put("p_target",target); args.put("p_action",action);
        args.put("p_upload_id",upload); args.put("p_extension",extension);
        Map<?,?> reserved=row(user.rpc(auth,"begin_catalog_operation",args));
        Operation operation=receipt(reserved,actor,request,kind,target,action);
        if(Set.of("complete","cancelled").contains(operation.status())) return operation;
        requireAdmin(auth);
        Map<?,?> claim=row(server.rpc(serverAuthorization,"claim_catalog_operation",Map.of("p_request_id",request)));
        operation=receipt(claim,actor,request,kind,target,action);
        if(Set.of("complete","cancelled").contains(operation.status())) return operation;
        UUID token=id(claim.get("execution_token"));
        List<String> candidates=keys(claim.get("cleanup_keys"));
        var executor=Map.<String,Object>of("p_request_id",request,"p_execution_token",token);
        try {
            requireAdmin(auth);
            if("publish".equals(action)) {
                if(!upload.equals(id(claim.get("upload_id"))) || !extension.equals(claim.get("extension")))
                    throw new SupabaseCaller.UpstreamFailure();
                UUID asset=id(claim.get("asset_id"));
                String expected="catalog/"+asset+("png".equals(extension)?".png":".jpg");
                if(!expected.equals(claim.get("asset_key"))
                    || !expected.equals(storage.publish(auth,actor,upload,extension,asset)))
                    throw new SupabaseCaller.UpstreamFailure();
            }
            Map<?,?> applied=row(server.rpc(serverAuthorization,"apply_catalog_operation",executor));
            receipt(applied,actor,request,kind,target,action);
            if(!Boolean.TRUE.equals(applied.get("db_applied"))) throw new SupabaseCaller.UpstreamFailure();
            List<String> cleanup=keys(applied.get("cleanup_keys"));
            if(!new HashSet<>(candidates).containsAll(cleanup)) throw new SupabaseCaller.UpstreamFailure();
            storage.removeCatalogAssets(cleanup);
            if("publish".equals(action)) storage.removeStaging(actor,upload,extension);
            Operation result=receipt(row(server.rpc(serverAuthorization,"finish_catalog_operation",executor)),
                actor,request,kind,target,action);
            if(!"complete".equals(result.status())) throw new SupabaseCaller.UpstreamFailure();
            return result;
        } catch(RuntimeException failure) {
            try {
                return receipt(row(server.rpc(serverAuthorization,"fail_catalog_operation",executor)),
                    actor,request,kind,target,action);
            } catch(RuntimeException receiptFailure) { throw new Unconfirmed(); }
        }
    }
    public Operation get(String auth,UUID request) {
        UUID actor=requireAdmin(auth);
        if(request==null) throw new IllegalArgumentException();
        return receipt(row(user.rpc(auth,"get_catalog_operation",Map.of("p_request_id",request))),actor,request,null,null,null);
    }
    private UUID requireAdmin(String auth) {
        UUID actor=caller.requireActiveUser(auth);
        if(!caller.isAdmin(auth)) throw new CatalogAdminService.AdminRequired();
        return actor;
    }
    private static Map<?,?> row(Object value) {
        if(value instanceof List<?> list && list.size()==1) value=list.getFirst();
        if(!(value instanceof Map<?,?> result)) throw new SupabaseCaller.UpstreamFailure();
        return result;
    }
    private static UUID id(Object value) {
        try { return UUID.fromString((String)value); }
        catch(RuntimeException e) { throw new SupabaseCaller.UpstreamFailure(); }
    }
    private static Operation receipt(Map<?,?> r,UUID actor,UUID request,String kind,UUID target,String action) {
        try {
            UUID actualId=id(r.get("id")), actualTarget=id(r.get("target_id"));
            String k=(String)r.get("kind"), a=(String)r.get("action"), status=(String)r.get("status");
            String completed=(String)r.get("completed_at");
            if(!actualId.equals(request) || !actor.equals(id(r.get("actor_id")))
                || (kind!=null && !kind.equals(k)) || (target!=null && !target.equals(actualTarget))
                || (action!=null && !action.equals(a))
                || !Set.of("restaurant","dish","article","editorial_selection").contains(k)
                || !Set.of("publish","delete").contains(a) || !Set.of("pending","partial","complete","cancelled").contains(status)
                || ("complete".equals(status)!=(completed!=null))) throw new IllegalArgumentException();
            String key="complete".equals(status)?(String)r.get("asset_key"):null;
            if(key!=null && !key.matches("catalog/[0-9a-f-]{36}\\.(png|jpg)")) throw new IllegalArgumentException();
            return new Operation(actualId,k,actualTarget,a,status,completed,key);
        } catch(RuntimeException e) { throw new SupabaseCaller.UpstreamFailure(); }
    }
    private static List<String> keys(Object value) {
        if(!(value instanceof List<?> list) || list.size()>100_000) throw new SupabaseCaller.UpstreamFailure();
        var result=new ArrayList<String>();
        for(Object item:list) {
            if(!(item instanceof String key) || !key.matches("catalog/[0-9a-f-]{36}\\.(png|jpg)"))
                throw new SupabaseCaller.UpstreamFailure();
            result.add(key);
        }
        return List.copyOf(result);
    }
    public static final class Unconfirmed extends RuntimeException {
        public Unconfirmed() { super("Catalog operation outcome unconfirmed"); }
    }
}
