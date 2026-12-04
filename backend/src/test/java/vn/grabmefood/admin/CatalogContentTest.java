package vn.grabmefood.admin;

import java.util.*;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class CatalogContentTest {
    private Map<String, Object> restaurant() {
        return new HashMap<>(Map.of("slug", "quan-demo", "name_vi", "Quán demo",
            "name_en", "Demo", "address", "Địa chỉ", "is_public", true));
    }

    @Test void createRequiresExplicitVisibilityAndBothLanguages() {
        var body = restaurant();
        body.remove("is_public");
        assertThrows(IllegalArgumentException.class, () -> CatalogContent.validate("restaurant", body, true));
        body.put("is_public", false);
        body.remove("name_en");
        assertThrows(IllegalArgumentException.class, () -> CatalogContent.validate("restaurant", body, true));
    }

    @Test void createNormalizesTextWithoutMutatingInput() {
        var body = restaurant();
        body.put("name_vi", "  Quán demo  ");
        var result = CatalogContent.validate("restaurant", body, true);
        assertEquals("Quán demo", result.get("name_vi"));
        assertEquals("  Quán demo  ", body.get("name_vi"));
    }

    @Test void rejectsMassAssignmentAndVisibilityChangeThroughContentPatch() {
        for (String field : List.of("id", "author_id", "published_at", "created_at", "is_admin")) {
            var body = restaurant(); body.put(field, "injected");
            assertThrows(IllegalArgumentException.class, () -> CatalogContent.validate("restaurant", body, true));
        }
        assertThrows(IllegalArgumentException.class,
            () -> CatalogContent.validate("restaurant", Map.of("is_public", true), false));
    }

    @Test void rejectsEmptyPatchUnknownKindAndWrongTypes() {
        assertThrows(IllegalArgumentException.class, () -> CatalogContent.validate("dish", Map.of(), false));
        assertThrows(IllegalArgumentException.class, () -> CatalogContent.validate("account_states", Map.of(), true));
        assertThrows(IllegalArgumentException.class,
            () -> CatalogContent.validate("restaurant", Map.of("name_vi", 42), false));
        assertThrows(IllegalArgumentException.class,
            () -> CatalogContent.validate("restaurant", Map.of("name_vi", " "), false));
    }

    @Test void validatesSlugAndSchemaTextLengthsIncludingUnicode() {
        var body = restaurant(); body.put("slug", "../rest/v1");
        assertThrows(IllegalArgumentException.class, () -> CatalogContent.validate("restaurant", body, true));
        body.put("slug", "demo"); body.put("name_vi", "a".repeat(201));
        assertThrows(IllegalArgumentException.class, () -> CatalogContent.validate("restaurant", body, true));
        body.put("name_vi", "🍜".repeat(200));
        assertEquals("🍜".repeat(200), CatalogContent.validate("restaurant", body, true).get("name_vi"));
    }

    @Test void dishRequiresValidParentAndNonnegativeIntegerPrice() {
        var body = new HashMap<String, Object>(Map.of("name_vi", "Món", "name_en", "Dish", "is_public", false));
        assertThrows(IllegalArgumentException.class, () -> CatalogContent.validate("dish", body, true));
        body.put("restaurant_id", "00000000-0000-0000-0000-000000000003");
        body.put("price_vnd", -1);
        assertThrows(IllegalArgumentException.class, () -> CatalogContent.validate("dish", body, true));
        body.put("price_vnd", 1.5);
        assertThrows(IllegalArgumentException.class, () -> CatalogContent.validate("dish", body, true));
        body.put("price_vnd", 25000);
        assertEquals(25000, CatalogContent.validate("dish", body, true).get("price_vnd"));
    }

    @Test void nullablePriceAndImageAllowClearingButUnknownImageKeyDoesNot() {
        var body = new HashMap<String, Object>();
        body.put("price_vnd", null); body.put("image_key", null);
        assertTrue(CatalogContent.validate("dish", body, false).containsKey("price_vnd"));
        assertThrows(IllegalArgumentException.class,
            () -> CatalogContent.validate("dish", Map.of("image_key", "unapproved-provider"), false));
    }

    @Test void articleAndSelectionUseTitlesNotRestaurantNames() {
        for (String kind : List.of("article", "editorial_selection")) {
            var body = Map.<String, Object>of("slug", "demo", "title_vi", "Tiêu đề", "title_en", "Title", "is_public", false);
            assertEquals("Title", CatalogContent.validate(kind, body, true).get("title_en"));
            assertThrows(IllegalArgumentException.class,
                () -> CatalogContent.validate(kind, Map.of("name_vi", "Wrong"), false));
        }
    }

    @Test void restaurantMapMatchesExistingSafeGoogleMapsPolicy() {
        var body = Map.<String, Object>of("map_url", "https://www.google.com/maps?q=demo",
            "latitude", 10.87, "longitude", 106.8);
        assertEquals(10.87, CatalogContent.validate("restaurant", body, false).get("latitude"));
        for (String url : List.of("javascript:alert(1)", "https://evil.example/maps", "https://google.com.evil.example/maps",
            "https://user:pass@google.com/maps", "https://google.com:444/maps", "https://google.com/search?q=maps")) {
            assertThrows(IllegalArgumentException.class,
                () -> CatalogContent.validate("restaurant", Map.of("map_url", url), false));
        }
    }

    @Test void mapAndCoordinatesCanBeClearedButCannotExceedGeographicBounds() {
        var body = new HashMap<String, Object>();
        body.put("map_url", null); body.put("latitude", null); body.put("longitude", null);
        assertEquals(3, CatalogContent.validate("restaurant", body, false).size());
        for (Object value : List.of(91, Double.NaN, "10.87")) {
            assertThrows(IllegalArgumentException.class,
                () -> CatalogContent.validate("restaurant", Map.of("latitude", value), false));
        }
        assertThrows(IllegalArgumentException.class,
            () -> CatalogContent.validate("restaurant", Map.of("longitude", -181), false));
    }
}
