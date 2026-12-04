package vn.grabmefood.admin;
import java.util.UUID;
import org.junit.jupiter.api.*;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
class CatalogLifecycleControllerTest {
 private CatalogLifecycleService service;
 private MockMvc mvc;
 private static final UUID ID=UUID.fromString("98000000-0000-0000-0000-000000000003");
 private final String path="/api/admin/catalog/restaurant/"+ID+"/operations";
 @BeforeEach void setup() {
  service=mock(CatalogLifecycleService.class);
  mvc=MockMvcBuilders.standaloneSetup(new CatalogLifecycleController(service)).build();
 }
 @Test void missingAuthCannotExecute() throws Exception {
  mvc.perform(post(path).contentType("application/json").content("{\"action\":\"delete\",\"requestId\":\""+ID+"\"}"))
    .andExpect(status().isUnauthorized()).andExpect(header().string("Cache-Control","no-store"));
  verifyNoInteractions(service);
 }
 @Test void partialIsAcceptedAndNeverInventedComplete() throws Exception {
  when(service.execute("Bearer caller",ID,"restaurant",ID,"delete",null,null))
   .thenReturn(new CatalogLifecycleService.Operation(ID,"restaurant",ID,"delete","partial",null,null));
  mvc.perform(post(path).header("Authorization","Bearer caller").contentType("application/json")
   .content("{\"action\":\"delete\",\"requestId\":\""+ID+"\"}")).andExpect(status().isAccepted())
   .andExpect(jsonPath("$.status").value("partial")).andExpect(header().string("Cache-Control","no-store"));
 }
 @Test void completeReceiptIsReadableWithoutCompletionEndpoint() throws Exception {
  when(service.get("Bearer caller",ID)).thenReturn(
   new CatalogLifecycleService.Operation(ID,"restaurant",ID,"delete","complete","2026-12-04T00:00:00Z",null));
  mvc.perform(get("/api/admin/catalog-operations/"+ID).header("Authorization","Bearer caller"))
   .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("complete"));
  mvc.perform(post("/api/admin/catalog-operations/"+ID+"/complete").header("Authorization","Bearer caller"))
   .andExpect(status().isNotFound());
 }
 @Test void missingRequestIsInvalidAndUnconfiguredStorageFailsClosed() throws Exception {
  mvc.perform(post(path).header("Authorization","Bearer caller").contentType("application/json").content("{\"action\":\"delete\"}"))
   .andExpect(status().isBadRequest());
  verifyNoInteractions(service);
  mvc=MockMvcBuilders.standaloneSetup(new CatalogLifecycleController("","","","","")).build();
  mvc.perform(post(path).header("Authorization","Bearer caller").contentType("application/json")
   .content("{\"action\":\"delete\",\"requestId\":\""+ID+"\"}")).andExpect(status().isServiceUnavailable());
 }
}
