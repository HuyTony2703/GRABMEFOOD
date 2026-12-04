package vn.grabmefood.admin;

import java.util.*;
import org.junit.jupiter.api.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import vn.grabmefood.collection.*;

class CatalogLifecycleServiceTest {
    private SupabaseCaller caller;
    private UserDataApi user, server;
    private SupabaseCatalogStorage storage;
    private CatalogLifecycleService service;
    private static final UUID ACTOR=UUID.fromString("98000000-0000-0000-0000-000000000001");
    private static final UUID TARGET=UUID.fromString("98000000-0000-0000-0000-000000000002");
    private static final UUID REQUEST=UUID.fromString("98000000-0000-0000-0000-000000000003");
    private static final UUID UPLOAD=UUID.fromString("98000000-0000-0000-0000-000000000004");
    private static final UUID ASSET=UUID.fromString("98000000-0000-0000-0000-000000000005");
    private static final UUID TOKEN=UUID.fromString("98000000-0000-0000-0000-000000000006");
    private String action;
    private Map<String,Object> row(String status, boolean privileged) {
        var r=new HashMap<String,Object>();
        r.put("id",REQUEST.toString()); r.put("actor_id",ACTOR.toString());
        r.put("kind","restaurant"); r.put("target_id",TARGET.toString()); r.put("action",action);
        r.put("status",status); r.put("completed_at",status.equals("complete") ? "2026-12-04T00:00:00Z" : null);
        r.put("asset_id",action.equals("publish") ? ASSET.toString() : null);
        r.put("asset_key",action.equals("publish") ? "catalog/"+ASSET+".png" : null);
        r.put("upload_id",action.equals("publish") ? UPLOAD.toString() : null);
        r.put("extension",action.equals("publish") ? "png" : null);
        r.put("db_applied",false);
        if(privileged) { r.put("execution_token",TOKEN.toString()); r.put("cleanup_keys",List.of()); }
        return r;
    }
    @BeforeEach void setup() {
        caller=mock(SupabaseCaller.class); user=mock(UserDataApi.class); server=mock(UserDataApi.class);
        storage=mock(SupabaseCatalogStorage.class); action="publish";
        service=new CatalogLifecycleService(caller,user,server,"Bearer server",storage);
        when(caller.requireActiveUser("Bearer caller")).thenReturn(ACTOR);
        when(caller.isAdmin("Bearer caller")).thenReturn(true);
        when(user.rpc(eq("Bearer caller"),eq("begin_catalog_operation"),anyMap())).thenAnswer(i->row("pending",false));
        when(server.rpc(eq("Bearer server"),eq("claim_catalog_operation"),anyMap())).thenAnswer(i->row("pending",true));
        when(server.rpc(eq("Bearer server"),eq("apply_catalog_operation"),anyMap())).thenAnswer(i->{
            var r=row("pending",true); r.put("db_applied",true); return r;
        });
        when(server.rpc(eq("Bearer server"),eq("finish_catalog_operation"),anyMap())).thenAnswer(i->row("complete",false));
        when(server.rpc(eq("Bearer server"),eq("fail_catalog_operation"),anyMap())).thenAnswer(i->row("partial",false));
        when(storage.publish("Bearer caller",ACTOR,UPLOAD,"png",ASSET)).thenReturn("catalog/"+ASSET+".png");
    }
    @Test void publishReservesClaimsUploadsAppliesCleansThenFinishes() {
        assertEquals("complete",service.execute("Bearer caller",REQUEST,"restaurant",TARGET,"publish",UPLOAD,"png").status());
        var order=inOrder(user,server,storage);
        order.verify(user).rpc(eq("Bearer caller"),eq("begin_catalog_operation"),anyMap());
        order.verify(server).rpc(eq("Bearer server"),eq("claim_catalog_operation"),anyMap());
        order.verify(storage).publish("Bearer caller",ACTOR,UPLOAD,"png",ASSET);
        order.verify(server).rpc(eq("Bearer server"),eq("apply_catalog_operation"),anyMap());
        order.verify(storage).removeCatalogAssets(List.of());
        order.verify(storage).removeStaging(ACTOR,UPLOAD,"png");
        order.verify(server).rpc(eq("Bearer server"),eq("finish_catalog_operation"),anyMap());
    }
    @Test void deletionUsesSameReceiptsWithoutUploadingOrDeletingAccount() {
        action="delete";
        assertEquals("complete",service.execute("Bearer caller",REQUEST,"restaurant",TARGET,"delete",null,null).status());
        verify(storage,never()).publish(any(),any(),any(),any(),any());
        verify(storage,never()).removeStaging(any(),any(),any());
    }
    @Test void missingPrivilegeNeverReservesOrTouchesStorage() {
        when(caller.isAdmin("Bearer caller")).thenReturn(false);
        assertThrows(CatalogAdminService.AdminRequired.class,()->service.execute("Bearer caller",REQUEST,"restaurant",TARGET,"delete",null,null));
        verifyNoInteractions(user,server,storage);
    }
    @Test void wrongActorReceiptCannotClaimOrUpload() {
        var bad=row("pending",false); bad.put("actor_id",TARGET.toString());
        when(user.rpc(eq("Bearer caller"),eq("begin_catalog_operation"),anyMap())).thenReturn(bad);
        assertThrows(SupabaseCaller.UpstreamFailure.class,()->service.execute("Bearer caller",REQUEST,"restaurant",TARGET,"publish",UPLOAD,"png"));
        verifyNoInteractions(server,storage);
    }
    @Test void failedUploadKeepsPartialAndDoesNotAttach() {
        when(storage.publish(any(),any(),any(),any(),any())).thenThrow(new SupabaseCatalogStorage.Unavailable());
        assertEquals("partial",service.execute("Bearer caller",REQUEST,"restaurant",TARGET,"publish",UPLOAD,"png").status());
        verify(server,never()).rpc(any(),eq("apply_catalog_operation"),anyMap());
    }
    @Test void cleanupFailureCannotComplete() {
        doThrow(new SupabaseCatalogStorage.Unavailable()).when(storage).removeStaging(any(),any(),any());
        assertEquals("partial",service.execute("Bearer caller",REQUEST,"restaurant",TARGET,"publish",UPLOAD,"png").status());
        verify(server,never()).rpc(any(),eq("finish_catalog_operation"),anyMap());
    }
    @Test void completeRetryNeverReuploadsOrReclaims() {
        when(user.rpc(eq("Bearer caller"),eq("begin_catalog_operation"),anyMap())).thenAnswer(i->row("complete",false));
        assertEquals("complete",service.execute("Bearer caller",REQUEST,"restaurant",TARGET,"publish",UPLOAD,"png").status());
        verifyNoInteractions(server,storage);
    }
    @Test void failedFailureReceiptDoesNotFabricatePartial() {
        when(storage.publish(any(),any(),any(),any(),any())).thenThrow(new SupabaseCatalogStorage.Unavailable());
        when(server.rpc(any(),eq("fail_catalog_operation"),anyMap())).thenThrow(new SupabaseCaller.UpstreamFailure());
        assertThrows(CatalogLifecycleService.Unconfirmed.class,()->service.execute("Bearer caller",REQUEST,"restaurant",TARGET,"publish",UPLOAD,"png"));
    }
}
