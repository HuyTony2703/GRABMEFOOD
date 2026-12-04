package vn.grabmefood.admin;

import java.net.URI;
import java.net.http.HttpClient;
import java.time.Duration;
import java.util.*;
import org.springframework.http.*;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.client.*;

/**
 * Storage transport only, deliberately not auto-wired or exposed as a controller.
 * A caller-authorized lifecycle must reserve an immutable asset ID and attach the
 * resulting key to Catalog. A successful upload is not completion of that lifecycle.
 */
public final class SupabaseCatalogStorage implements AccountLifecycleService.DeletionCleanup {
    private final RestClient client;
    private final String publicKey, serverKey, stagingBucket, publicBucket;
    private final CatalogImageValidator validator = new CatalogImageValidator(5_242_880, 20_000_000);

    public SupabaseCatalogStorage(String url, String publicKey, String serverKey,
                                   String stagingBucket, String publicBucket) {
        URI origin;
        try { origin = URI.create(url); }
        catch (RuntimeException e) { throw new IllegalArgumentException("Invalid Storage configuration"); }
        boolean local = "127.0.0.1".equals(origin.getHost()) || "localhost".equals(origin.getHost())
            || "[::1]".equals(origin.getHost());
        if (origin.getHost() == null || origin.getUserInfo() != null || origin.getQuery() != null
            || origin.getFragment() != null || !(origin.getPath().isEmpty() || "/".equals(origin.getPath()))
            || !("https".equals(origin.getScheme()) || (local && "http".equals(origin.getScheme())))
            || publicKey == null || publicKey.isBlank() || serverKey == null || serverKey.isBlank()
            || !bucket(stagingBucket) || !bucket(publicBucket) || stagingBucket.equals(publicBucket))
            throw new IllegalArgumentException("Invalid Storage configuration");
        this.publicKey = publicKey; this.serverKey = serverKey;
        this.stagingBucket = stagingBucket; this.publicBucket = publicBucket;
        var http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5))
            .followRedirects(HttpClient.Redirect.NEVER).build();
        var factory = new JdkClientHttpRequestFactory(http);
        factory.setReadTimeout(Duration.ofSeconds(10));
        client = RestClient.builder().baseUrl(url.replaceAll("/$", "")).requestFactory(factory).build();
    }

    /**
     * Downloads with caller JWT/RLS, sanitizes that exact snapshot, uploads the
     * sanitized bytes under a Catalog-owned immutable key. Never copies raw staging.
     * No automatic retry/upsert: an uncertain upload needs lifecycle reconciliation.
     */
    public String publish(String authorization, UUID owner, UUID upload, String extension, UUID asset) {
        if (authorization == null || !authorization.startsWith("Bearer ") || authorization.length() <= 7
            || owner == null || upload == null || asset == null
            || !("png".equals(extension) || "jpg".equals(extension) || "jpeg".equals(extension)))
            throw new IllegalArgumentException();
        try {
            CatalogImageValidator.Image image = client.get()
                .uri("/storage/v1/object/authenticated/" + stagingBucket + "/" + owner + "/" + upload + "." + extension)
                .header("apikey", publicKey).header("Authorization", authorization)
                .exchange((request, response) -> {
                    if (response.getStatusCode().value() != 200) throw new Unavailable();
                    MediaType type = response.getHeaders().getContentType();
                    String mime = type == null ? null : type.getType() + "/" + type.getSubtype();
                    String expected = "png".equals(extension) ? "image/png" : "image/jpeg";
                    if (!expected.equals(mime)) throw new CatalogImageValidator.InvalidImage();
                    return validator.validate(response.getBody(), mime);
                });
            if (image == null) throw new Unavailable();
            String key = "catalog/" + asset + ("image/png".equals(image.contentType()) ? ".png" : ".jpg");
            client.post().uri("/storage/v1/object/" + publicBucket + "/" + key)
                .header("apikey", serverKey).header("Authorization", "Bearer " + serverKey)
                .header("x-upsert", "false").contentType(MediaType.parseMediaType(image.contentType()))
                .body(image.bytes()).exchange((request, response) -> {
                    int status = response.getStatusCode().value();
                    if (status != 200 && status != 201) throw new Unavailable();
                    return null;
                });
            return key;
        } catch (RestClientException | InvalidMediaTypeException e) {
            // Provider errors must not include body, secrets, request headers or cause.
            throw new Unavailable();
        }
    }

    private static boolean bucket(String name) {
        return name != null && name.matches("[a-z0-9][a-z0-9-]{0,62}");
    }

    /** Keys must come from the applied server receipt, never directly from a browser. */
    public void removeCatalogAssets(List<String> keys) {
        if (keys == null || keys.size() > 100_000) throw new IllegalArgumentException();
        for (String key : keys) {
            if (key == null || !key.matches("catalog/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.(png|jpg)"))
                throw new IllegalArgumentException();
        }
        for (int offset=0; offset<keys.size(); offset+=100)
            remove(publicBucket, keys.subList(offset,Math.min(offset+100,keys.size())));
    }
    public void removeStaging(UUID owner, UUID upload, String extension) {
        if (owner == null || upload == null || !Set.of("png","jpg","jpeg").contains(extension))
            throw new IllegalArgumentException();
        remove(stagingBucket,List.of(owner+"/"+upload+"."+extension));
    }
    private void remove(String bucket,List<String> paths) {
        try {
            client.method(HttpMethod.DELETE).uri("/storage/v1/object/"+bucket)
                .header("apikey",serverKey).header("Authorization","Bearer "+serverKey)
                .contentType(MediaType.APPLICATION_JSON).body(Map.of("prefixes",paths))
                .exchange((request,response)->{
                    if(response.getStatusCode().value()!=200) throw new Unavailable();
                    return null;
                });
        } catch(RestClientException e) { throw new Unavailable(); }
    }

    /**
     * Called only after lifecycle has durably frozen the target, so JWT staging
     * INSERT is denied. Always re-list page zero after removal; offsets would skip
     * entries in the shrinking set. Catalog/public bucket is never touched.
     */
    @Override public void confirmCleanup(UUID target) {
        if (target == null) throw new IllegalArgumentException();
        Set<String> previous = Set.of();
        try {
            for (int batch = 0; batch < 1000; batch++) {
                List<?> rows = client.post().uri("/storage/v1/object/list/" + stagingBucket)
                    .header("apikey", serverKey).header("Authorization", "Bearer " + serverKey)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("prefix", target + "/", "limit", 100, "offset", 0,
                        "sortBy", Map.of("column", "name", "order", "asc")))
                    .exchange((request, response) -> {
                        if (response.getStatusCode().value() != 200) throw new Unavailable();
                        return response.bodyTo(List.class);
                    });
                if (rows == null || rows.size() > 100) throw new Unavailable();
                if (rows.isEmpty()) return;
                var paths = new LinkedHashSet<String>();
                for (Object item : rows) {
                    if (!(item instanceof Map<?, ?> row) || !(row.get("id") instanceof String)
                        || !(row.get("name") instanceof String name)
                        || !name.matches("[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.(png|jpg|jpeg)")
                        || !paths.add(target + "/" + name)) throw new Unavailable();
                }
                if (!Collections.disjoint(previous, paths)) throw new Unavailable();
                previous = paths;
                client.method(HttpMethod.DELETE).uri("/storage/v1/object/" + stagingBucket)
                    .header("apikey", serverKey).header("Authorization", "Bearer " + serverKey)
                    .contentType(MediaType.APPLICATION_JSON).body(Map.of("prefixes", paths))
                    .exchange((request, response) -> {
                        if (response.getStatusCode().value() != 200) throw new Unavailable();
                        return null;
                    });
            }
            // Bounded work per execution; never report a partially drained prefix complete.
            throw new Unavailable();
        } catch (RestClientException e) {
            throw new Unavailable();
        }
    }
    public static final class Unavailable extends RuntimeException {
        public Unavailable() { super("Storage operation unconfirmed"); }
    }
}
