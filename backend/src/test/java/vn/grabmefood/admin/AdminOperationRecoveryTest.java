package vn.grabmefood.admin;
import java.util.*;
import org.junit.jupiter.api.*;
import static org.mockito.Mockito.*;
import static org.junit.jupiter.api.Assertions.*;
import vn.grabmefood.collection.*;
class AdminOperationRecoveryTest {
 private UserDataApi server;
 private SupabaseCatalogStorage storage;
 private AdminOperationRecovery recovery;
 private static final UUID ID=UUID.fromString("99000000-0000-0000-0000-000000000003");
 private static final String TOKEN="99000000-0000-0000-0000-000000000004";
 private static final String TARGET="99000000-0000-0000-0000-000000000002";
 private Map<String,Object> row(String domain,String action) {
  return new HashMap<>(Map.of("id",ID.toString(),"action",action,"status","partial",
   "target_id",TARGET,"execution_token",TOKEN,"cleanup_keys",List.of(),"db_applied",true));
 }
 @BeforeEach void setup() {
  server=mock(UserDataApi.class); storage=mock(SupabaseCatalogStorage.class);
  recovery=new AdminOperationRecovery(server,"Bearer server",storage);
 }
 @Test void dryRunNeverCleansOrCompletesAndCannotExposeExecutionCapability() {
  when(server.rpc(any(),eq("inspect_admin_operation"),anyMap())).thenReturn(row("account","lock"));
  var preview=recovery.preview("account",ID);
  assertEquals("partial",preview.status()); assertFalse(preview.toString().contains(TOKEN));
  verifyNoInteractions(storage);
  verify(server,never()).rpc(any(),eq("recover_admin_operation"),anyMap());
 }
 @Test void noConfirmationMeansNoNetworkOrStorageMutation() {
  assertThrows(IllegalArgumentException.class,()->recovery.confirm("account",ID,false));
  verifyNoInteractions(server,storage);
 }
 @Test void accountDeleteConfirmsStagingBeforeFinalizingWithoutReplayingAuth() {
  when(server.rpc(any(),eq("inspect_admin_operation"),anyMap())).thenReturn(row("account","delete"));
  when(server.rpc(any(),eq("recover_admin_operation"),anyMap())).thenReturn(Map.of("id",ID.toString(),"status","complete"));
  assertEquals("complete",recovery.confirm("account",ID,true).status());
  var order=inOrder(storage,server);
  order.verify(server).rpc(any(),eq("inspect_admin_operation"),anyMap());
  order.verify(storage).confirmCleanup(UUID.fromString(TARGET));
  order.verify(server).rpc(eq("Bearer server"),eq("recover_admin_operation"),argThat(m->Boolean.TRUE.equals(m.get("p_executor_quiescent"))));
 }
 @Test void catalogDeletionAppliesThenCleansBeforeCompletion() {
  when(server.rpc(any(),eq("inspect_admin_operation"),anyMap())).thenReturn(row("catalog","delete"));
  when(server.rpc(any(),eq("apply_catalog_operation"),anyMap())).thenReturn(row("catalog","delete"));
  when(server.rpc(any(),eq("recover_admin_operation"),anyMap())).thenReturn(Map.of("id",ID.toString(),"status","complete"));
  assertEquals("complete",recovery.confirm("catalog",ID,true).status());
  verify(storage).removeCatalogAssets(List.of());
 }
 @Test void missingClaimOrUnconfirmedCleanupNeverFinalizes() {
  var r=row("account","delete"); r.remove("execution_token");
  when(server.rpc(any(),eq("inspect_admin_operation"),anyMap())).thenReturn(r);
  assertThrows(SupabaseCaller.UpstreamFailure.class,()->recovery.confirm("account",ID,true));
  verifyNoInteractions(storage); verify(server,never()).rpc(any(),eq("recover_admin_operation"),anyMap());
 }
 @Test void invalidImageCanBeCancelledAfterQuiescenceWithoutDeletingThePreviousImage() {
  var r=row("catalog","publish"); r.put("db_applied",false);
  r.put("actor_id","99000000-0000-0000-0000-000000000001");
  r.put("upload_id","99000000-0000-0000-0000-000000000005"); r.put("extension","png");
  r.put("cancel_cleanup_keys",List.of("catalog/99000000-0000-0000-0000-000000000006.png"));
  when(server.rpc(any(),eq("inspect_admin_operation"),anyMap())).thenReturn(r);
  when(server.rpc(any(),eq("prepare_catalog_cancellation"),anyMap())).thenReturn(r);
  when(server.rpc(any(),eq("finish_catalog_cancellation"),anyMap()))
   .thenReturn(Map.of("id",ID.toString(),"status","cancelled"));
  assertEquals("cancelled",recovery.cancelCatalog(ID,true).status());
  verify(storage).removeCatalogAssets(List.of("catalog/99000000-0000-0000-0000-000000000006.png"));
  verify(storage).removeStaging(any(),any(),eq("png"));
  verify(server,never()).rpc(any(),eq("apply_catalog_operation"),anyMap());
 }
 @Test void alreadyAppliedCatalogMutationCannotBeCancelledAndUnconfirmedOperatorCannotCancel() {
  assertThrows(IllegalArgumentException.class,()->recovery.cancelCatalog(ID,false));
  verifyNoInteractions(server,storage);
  when(server.rpc(any(),eq("inspect_admin_operation"),anyMap())).thenReturn(row("catalog","publish"));
  assertThrows(SupabaseCaller.UpstreamFailure.class,()->recovery.cancelCatalog(ID,true));
  verifyNoInteractions(storage);
 }
}
