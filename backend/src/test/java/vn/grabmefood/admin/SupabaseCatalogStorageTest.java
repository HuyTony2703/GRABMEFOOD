package vn.grabmefood.admin;

import com.sun.net.httpserver.HttpServer;
import java.awt.image.BufferedImage;
import java.io.*;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.*;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.*;
import static org.junit.jupiter.api.Assertions.*;

class SupabaseCatalogStorageTest {
    private HttpServer upstream;
    private SupabaseCatalogStorage storage;
    private byte[] source;
    private int status = 200;
    private int uploadStatus = 200;
    private String contentType = "image/png";
    private final List<String> requests = new ArrayList<>();
    private byte[] published;
    private String readAuth, readKey, writeAuth, writeKey, upsert;
    private static final UUID OWNER = UUID.fromString("00000000-0000-0000-0000-000000000001");
    private static final UUID UPLOAD = UUID.fromString("00000000-0000-0000-0000-000000000002");
    private static final UUID ASSET = UUID.fromString("00000000-0000-0000-0000-000000000003");

    @BeforeEach void start() throws Exception {
        var out = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(2, 3, BufferedImage.TYPE_INT_RGB), "png", out);
        source = Arrays.copyOf(out.toByteArray(), out.size() + 20);
        System.arraycopy("private-tail".getBytes(StandardCharsets.UTF_8), 0, source, out.size(), 12);
        upstream = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        upstream.createContext("/", exchange -> {
            String method = exchange.getRequestMethod();
            requests.add(method + " " + exchange.getRequestURI().getPath());
            byte[] response;
            if (method.equals("GET")) {
                readAuth = exchange.getRequestHeaders().getFirst("Authorization");
                readKey = exchange.getRequestHeaders().getFirst("apikey");
                response = source;
                exchange.getResponseHeaders().set("Content-Type", contentType);
            } else {
                published = exchange.getRequestBody().readAllBytes();
                writeAuth = exchange.getRequestHeaders().getFirst("Authorization");
                writeKey = exchange.getRequestHeaders().getFirst("apikey");
                upsert = exchange.getRequestHeaders().getFirst("x-upsert");
                response = "{}".getBytes(StandardCharsets.UTF_8);
            }
            if (status == 302) exchange.getResponseHeaders().set("Location", "/must-not-follow");
            exchange.sendResponseHeaders(method.equals("GET") ? status : uploadStatus, response.length);
            exchange.getResponseBody().write(response); exchange.close();
        });
        upstream.start();
        storage = new SupabaseCatalogStorage("http://127.0.0.1:" + upstream.getAddress().getPort(),
            "fixture-public", "fixture-server", "gmf-staging", "gmf-public");
    }
    @AfterEach void stop() { upstream.stop(0); }

    @Test void publishesOnlySanitizedBytesWithCallerReadAndServerWrite() throws Exception {
        assertEquals("catalog/" + ASSET + ".png",
            storage.publish("Bearer caller", OWNER, UPLOAD, "png", ASSET));
        assertEquals(List.of("GET /storage/v1/object/authenticated/gmf-staging/" + OWNER + "/" + UPLOAD + ".png",
            "POST /storage/v1/object/gmf-public/catalog/" + ASSET + ".png"), requests);
        assertEquals("Bearer caller", readAuth); assertEquals("fixture-public", readKey);
        assertEquals("Bearer fixture-server", writeAuth); assertEquals("fixture-server", writeKey);
        assertEquals("false", upsert);
        assertFalse(new String(published, StandardCharsets.ISO_8859_1).contains("private-tail"));
        assertEquals(2, ImageIO.read(new ByteArrayInputStream(published)).getWidth());
    }
    @Test void invalidImageNeverReachesPublicStorage() {
        source = "<svg>private</svg>".getBytes(StandardCharsets.UTF_8);
        assertThrows(CatalogImageValidator.InvalidImage.class,
            () -> storage.publish("Bearer caller", OWNER, UPLOAD, "png", ASSET));
        assertEquals(1, requests.size()); assertNull(published);
    }
    @Test void approvedFiveMiBLimitRejectsOversizeStagingBeforePublicWrite() {
        source = new byte[5_242_881];
        assertThrows(CatalogImageValidator.InvalidImage.class,
            () -> storage.publish("Bearer caller", OWNER, UPLOAD, "png", ASSET));
        assertNull(published);
    }
    @Test void approvedTwentyMegapixelLimitRejectsLargerImageBeforePublicWrite() throws Exception {
        var out = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(5000, 4001, BufferedImage.TYPE_BYTE_GRAY), "png", out);
        source = out.toByteArray();
        assertTrue(source.length < 5_242_880);
        assertThrows(CatalogImageValidator.InvalidImage.class,
            () -> storage.publish("Bearer caller", OWNER, UPLOAD, "png", ASSET));
        assertNull(published);
    }
    @Test void jpegUsesCanonicalCatalogExtensionAndDecoderMime() throws Exception {
        var out = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(2, 3, BufferedImage.TYPE_INT_RGB), "jpeg", out);
        source = out.toByteArray(); contentType = "image/jpeg"; uploadStatus = 201;
        assertEquals("catalog/" + ASSET + ".jpg",
            storage.publish("Bearer caller", OWNER, UPLOAD, "jpeg", ASSET));
        assertEquals(2, ImageIO.read(new ByteArrayInputStream(published)).getWidth());
    }
    @Test void conflictingOrFailedPublicUploadIsNeverReportedCompleteOrRetried() {
        for (int code : List.of(302, 400, 409, 500)) {
            requests.clear(); uploadStatus = code;
            assertThrows(SupabaseCatalogStorage.Unavailable.class,
                () -> storage.publish("Bearer caller", OWNER, UPLOAD, "png", ASSET));
            assertEquals(2, requests.size());
        }
    }
    @Test void extensionMimeMismatchNeverReachesPublicStorage() {
        contentType = "image/jpeg";
        assertThrows(CatalogImageValidator.InvalidImage.class,
            () -> storage.publish("Bearer caller", OWNER, UPLOAD, "png", ASSET));
        assertNull(published);
    }
    @Test void malformedProviderMimeDoesNotLeakRawHeader() {
        contentType = "private-provider-invalid-mime";
        var error = assertThrows(SupabaseCatalogStorage.Unavailable.class,
            () -> storage.publish("Bearer caller", OWNER, UPLOAD, "png", ASSET));
        assertFalse(error.toString().contains("private-provider")); assertNull(error.getCause());
        assertNull(published);
    }
    @Test void failuresAndRedirectsNeverPublishOrLeakProviderData() {
        for (int code : List.of(302, 401, 403, 404, 429, 500)) {
            status = code; requests.clear();
            var error = assertThrows(SupabaseCatalogStorage.Unavailable.class,
                () -> storage.publish("Bearer caller", OWNER, UPLOAD, "png", ASSET));
            assertEquals(1, requests.size()); assertNull(published);
            assertNull(error.getCause()); assertFalse(error.toString().contains("private-tail"));
        }
    }
    @Test void traversalAndUnsupportedExtensionsNeverSendRequests() {
        for (String ext : List.of("../png", "svg", "PNG", "png?x=y")) {
            assertThrows(IllegalArgumentException.class,
                () -> storage.publish("Bearer caller", OWNER, UPLOAD, ext, ASSET));
        }
        assertTrue(requests.isEmpty());
    }
    @Test void invalidConfigurationCannotLeakCredentialsToRemoteHttpOrPaths() {
        for (String url : List.of("http://example.com", "https://user:password@example.com", "https://example.com/path")) {
            assertThrows(IllegalArgumentException.class,
                () -> new SupabaseCatalogStorage(url, "public", "server", "staging", "published"));
        }
    }
}
