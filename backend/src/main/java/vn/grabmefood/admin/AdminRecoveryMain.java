package vn.grabmefood.admin;
import java.util.UUID;
import vn.grabmefood.collection.UserDataApi;

/** Explicit local/operator entry point. No Spring controller or scheduled job. */
public final class AdminRecoveryMain {
    private AdminRecoveryMain() {}
    public static void main(String[] args) {
        try {
            if(args.length!=2 && args.length!=4) throw new IllegalArgumentException();
            boolean confirm=args.length==4;
            boolean cancel=confirm && "--cancel".equals(args[2]);
            if(confirm && ((!cancel && !"--confirm".equals(args[2])) || !"--executor-quiescent".equals(args[3])
                || (cancel && !"catalog".equals(args[0]))))
                throw new IllegalArgumentException();
            String url=required("GMF_SUPABASE_URL"), key=required("GMF_SUPABASE_PUBLISHABLE_KEY"),
                secret=required("GMF_SUPABASE_SECRET_KEY"), staging=required("GMF_STORAGE_STAGING_BUCKET"),
                published=required("GMF_STORAGE_PUBLIC_BUCKET");
            if(!"gmf-staging".equals(staging) || !"gmf-public".equals(published)) throw new IllegalArgumentException();
            var recovery=new AdminOperationRecovery(new UserDataApi(url,secret),"Bearer "+secret,
                new SupabaseCatalogStorage(url,key,secret,staging,published));
            UUID id=UUID.fromString(args[1]);
            // The preview deliberately has no token, user payload, object keys or secret.
            System.out.println(cancel?recovery.cancelCatalog(id,true):confirm?recovery.confirm(args[0],id,true):recovery.preview(args[0],id));
        } catch(RuntimeException e) {
            System.err.println("Recovery unconfirmed. Use: account|catalog <operation-uuid> [--confirm --executor-quiescent]; Catalog-only cancellation: --cancel --executor-quiescent. No Auth command was replayed.");
            System.exit(2);
        }
    }
    private static String required(String name) {
        String value=System.getenv(name);
        if(value==null || value.isBlank()) throw new IllegalArgumentException();
        return value;
    }
}
