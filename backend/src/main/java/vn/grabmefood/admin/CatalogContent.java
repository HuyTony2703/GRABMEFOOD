package vn.grabmefood.admin;

import java.util.*;

/** Explicit content fields only; database constraints remain authoritative. */
final class CatalogContent {
    private CatalogContent() {}

    static Map<String, Object> validate(String kind, Map<String, Object> input, boolean create) {
        if (input == null || input.isEmpty() || kind == null) throw new IllegalArgumentException();
        Set<String> allowed = switch (kind) {
            case "restaurant" -> Set.of("slug", "name_vi", "name_en", "description_vi",
                "description_en", "address", "image_key", "map_url", "latitude", "longitude");
            case "dish" -> Set.of("restaurant_id", "name_vi", "name_en", "description_vi",
                "description_en", "price_vnd", "image_key");
            case "article" -> Set.of("slug", "title_vi", "title_en", "body_vi", "body_en", "image_key");
            case "editorial_selection" -> Set.of("slug", "title_vi", "title_en",
                "description_vi", "description_en", "sort_order", "image_key");
            default -> throw new IllegalArgumentException();
        };
        var result = new LinkedHashMap<String, Object>();
        for (var entry : input.entrySet()) {
            String key = entry.getKey();
            Object value = entry.getValue();
            if ("is_public".equals(key) && create) {
                if (!(value instanceof Boolean)) throw new IllegalArgumentException();
            } else {
                if (!allowed.contains(key)) throw new IllegalArgumentException();
                value = field(key, value);
            }
            result.put(key, value);
        }
        if (create) {
            List<String> required = switch (kind) {
                case "restaurant" -> List.of("slug", "name_vi", "name_en", "address", "is_public");
                case "dish" -> List.of("restaurant_id", "name_vi", "name_en", "is_public");
                default -> List.of("slug", "title_vi", "title_en", "is_public");
            };
            for (String key : required) if (!result.containsKey(key)) throw new IllegalArgumentException();
        }
        return result;
    }

    private static Object field(String key, Object value) {
        if ("latitude".equals(key) || "longitude".equals(key)) {
            if (value == null) return null;
            if (!(value instanceof Number number)) throw new IllegalArgumentException();
            double coordinate = number.doubleValue();
            int max = "latitude".equals(key) ? 90 : 180;
            if (!Double.isFinite(coordinate) || coordinate < -max || coordinate > max) throw new IllegalArgumentException();
            return value;
        }
        if ("map_url".equals(key)) {
            if (value == null) return null;
            if (!(value instanceof String link)) throw new IllegalArgumentException();
            java.net.URI uri = java.net.URI.create(link);
            String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase(Locale.ROOT), path = uri.getPath();
            boolean direct = ("google.com".equals(host) || "www.google.com".equals(host))
                && path != null && (path.equals("/maps") || path.startsWith("/maps/"));
            if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getUserInfo() != null
                || (uri.getPort() != -1 && uri.getPort() != 443)
                || !(direct || "maps.google.com".equals(host))) throw new IllegalArgumentException();
            return link;
        }
        if ("price_vnd".equals(key) || "sort_order".equals(key)) {
            if (value == null && "price_vnd".equals(key)) return null;
            if (!(value instanceof Byte || value instanceof Short || value instanceof Integer || value instanceof Long))
                throw new IllegalArgumentException();
            long number = ((Number) value).longValue();
            if (number < Integer.MIN_VALUE || number > Integer.MAX_VALUE
                || ("price_vnd".equals(key) && number < 0)) throw new IllegalArgumentException();
            return (int) number;
        }
        if ("image_key".equals(key)) {
            if (value == null || "pho".equals(value) || "rice".equals(value)) return value;
            throw new IllegalArgumentException();
        }
        if (!(value instanceof String text)) throw new IllegalArgumentException();
        if ("restaurant_id".equals(key)) {
            UUID id = UUID.fromString(text);
            if (!id.toString().equalsIgnoreCase(text)) throw new IllegalArgumentException();
            return id.toString();
        }
        if (key.startsWith("body_") || key.startsWith("description_")) return text;
        text = text.strip();
        int length = text.codePointCount(0, text.length());
        int max = "address".equals(key) ? 500 : ("slug".equals(key) ? Integer.MAX_VALUE : 200);
        if (length == 0 || length > max) throw new IllegalArgumentException();
        if ("slug".equals(key) && !text.matches("^[a-z0-9]+(-[a-z0-9]+)*$")) throw new IllegalArgumentException();
        return text;
    }
}
