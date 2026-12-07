package vn.grabmefood.collection;

import java.net.http.HttpClient;
import java.time.Duration;
import org.springframework.http.client.JdkClientHttpRequestFactory;

/** Shared connections only: credentials remain on each request/RestClient. */
public final class SupabaseHttpTransport {
    private static final HttpClient HTTP = HttpClient.newBuilder()
        .connectTimeout(Duration.ofSeconds(15))
        .followRedirects(HttpClient.Redirect.NEVER)
        .build();

    private SupabaseHttpTransport() {}

    public static JdkClientHttpRequestFactory requestFactory() {
        var factory = new JdkClientHttpRequestFactory(HTTP);
        factory.setReadTimeout(Duration.ofSeconds(30));
        // No application-level retry: a timed-out write may have committed.
        return factory;
    }
}
