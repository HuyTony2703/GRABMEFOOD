package vn.grabmefood.admin;

import java.net.URI;
import java.net.http.HttpClient;
import java.time.Duration;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.*;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.client.*;

/**
 * Server-only Auth Admin transport. Not a controller or an authorization guard.
 * Lifecycle orchestration must verify the caller and reserve the operation
 * before using this client. Deliberately not auto-wired until that path exists.
 */
public final class SupabaseAuthAdmin {
    private final RestClient client;

    public SupabaseAuthAdmin(String url, String serverKey) {
        URI origin;
        try { origin = URI.create(url); }
        catch (RuntimeException e) { throw new IllegalArgumentException("Invalid Auth Admin configuration"); }
        boolean local = "127.0.0.1".equals(origin.getHost()) || "localhost".equals(origin.getHost())
            || "[::1]".equals(origin.getHost());
        if (origin.getHost() == null || origin.getUserInfo() != null || origin.getQuery() != null
            || origin.getFragment() != null
            || !(origin.getPath().isEmpty() || "/".equals(origin.getPath()))
            || !("https".equals(origin.getScheme()) || (local && "http".equals(origin.getScheme())))
            || serverKey == null || serverKey.isBlank())
            throw new IllegalArgumentException("Invalid Auth Admin configuration");
        var http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5))
            .followRedirects(HttpClient.Redirect.NEVER).build();
        var factory = new JdkClientHttpRequestFactory(http);
        factory.setReadTimeout(Duration.ofSeconds(10));
        client = RestClient.builder().baseUrl(url.replaceAll("/$", ""))
            .requestFactory(factory).defaultHeader("apikey", serverKey)
            .defaultHeader("Authorization", "Bearer " + serverKey).build();
    }

    public void ban(UUID target, Duration duration) {
        if (duration == null || duration.isNegative() || duration.isZero()
            || duration.getNano() != 0 || duration.getSeconds() > Long.MAX_VALUE / 1_000_000_000L)
            throw new IllegalArgumentException();
        update(target, duration.getSeconds() + "s");
    }

    public void unban(UUID target) { update(target, "none"); }

    public void delete(UUID target) {
        request(target, HttpMethod.DELETE, Map.of("should_soft_delete", false));
    }

    private void update(UUID target, String duration) {
        Map<?, ?> user = request(target, HttpMethod.PUT, Map.of("ban_duration", duration));
        if (user == null || !target.toString().equals(user.get("id"))) throw new Unavailable();
    }

    private Map<?, ?> request(UUID target, HttpMethod method, Map<String, Object> body) {
        if (target == null) throw new IllegalArgumentException();
        try {
            var response = client.method(method).uri("/auth/v1/admin/users/" + target)
                .contentType(MediaType.APPLICATION_JSON).body(body).retrieve().toEntity(Map.class);
            if (response.getStatusCode().value() != 200 || response.getBody() == null) throw new Unavailable();
            return response.getBody();
        } catch (RestClientResponseException e) {
            if (e.getStatusCode().value() == 404) throw new UserNotFound();
            throw new Unavailable();
        } catch (RestClientException e) {
            // No provider response, request headers or cause is exposed.
            // Do not retry: a timeout can mean the operation already happened.
            throw new Unavailable();
        }
    }

    public static final class UserNotFound extends RuntimeException {
        public UserNotFound() { super("Auth user not found"); }
    }
    public static final class Unavailable extends RuntimeException {
        public Unavailable() { super("Auth Admin unavailable"); }
    }
}
