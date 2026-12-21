package lifeos_backend.service;

import org.junit.jupiter.api.Test;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class FoodResolverTest {

    private static Map<String, Object> food() {
        Map<String, Object> f = new LinkedHashMap<>();
        f.put("name", "Big Mac");
        f.put("brand", "McDonald's");
        f.put("fdcId", 123L);
        f.put("per100g", Map.of("calories", 257.0, "protein", 12.7, "carbs", 20.5, "fat", 14.0));
        f.put("portions", List.of(
                Map.of("label", "1 sandwich (219 g)", "grams", 219.0),
                Map.of("label", "1 cup (240 g)", "grams", 240.0),
                Map.of("label", "100 g", "grams", 100.0)));
        return f;
    }

    @Test
    void oneServingUsesTheFirstRealPortion() {
        Map<String, Object> s = FoodResolver.scale(food(), 1, "serving");
        assertEquals("Big Mac (McDonald's)", s.get("name"));
        assertEquals(563.0, s.get("calories"));
        assertEquals(219.0, s.get("grams"));
        assertEquals("1 sandwich (219 g)", s.get("servingLabel"));
        assertEquals(false, s.get("portionGuessed"));
    }

    @Test
    void weightUnitsUseThe100gPortion() {
        Map<String, Object> s = FoodResolver.scale(food(), 150, "g");
        assertEquals(386.0, s.get("calories"));
        assertEquals(150.0, s.get("grams"));
        assertEquals("100 g", s.get("servingLabel"));
        assertEquals(1.5, s.get("quantity"));
    }

    @Test
    void aUnitNamedInAPortionLabelUsesThatPortion() {
        Map<String, Object> s = FoodResolver.scale(food(), 2, "cup");
        assertEquals(480.0, s.get("grams"));
        assertEquals(false, s.get("portionGuessed"));
    }

    @Test
    void anUnknownVolumeUnitIsFlaggedAsGuessed() {
        assertEquals(true, FoodResolver.scale(food(), 3, "tbsp").get("portionGuessed"));
    }

    @Test
    void impossibleAmountsAreRejectedNotLogged() {
        assertNull(FoodResolver.scale(food(), 50, "lb"), "over 5 kg");
        assertNull(FoodResolver.scale(food(), 0.2, "g"), "below the 0.01 minimum quantity");
        assertNull(FoodResolver.scale(food(), 0, "serving"));
        assertNull(FoodResolver.scale(food(), -1, "serving"));
    }

    @Test
    void searchVariantsDropFillerThenBrandAndFlagTheGenericOne() {
        var v = FoodResolver.variants("burger from McDonald's");
        assertEquals(3, v.size());
        assertEquals("burger from McDonald's", v.get(0).query());
        assertFalse(v.get(0).approximate());
        assertEquals("burger McDonald's", v.get(1).query());
        assertFalse(v.get(1).approximate());
        assertEquals("burger", v.get(2).query());
        assertTrue(v.get(2).approximate(), "a brand-less match is only the closest one");
    }

    @Test
    void backupDatabaseHitsMustBeTheFoodItselfNotAProductThatMentionsIt() {
        assertTrue(FoodResolver.nameIsTheFood("Banana", "banana"));
        assertTrue(FoodResolver.nameIsTheFood("Bananas", "banana"));
        assertTrue(FoodResolver.nameIsTheFood("Bananas, raw", "banana"));
        assertFalse(FoodResolver.nameIsTheFood("Gerble - Organic Chocolate Cookie Flavored w/ Banana, 132g", "banana"));
        assertFalse(FoodResolver.nameIsTheFood("PRESIDENT BURGER CHEDDAR EMMENTAL 12 TRANCHES 200g", "burger"));
        assertFalse(FoodResolver.nameIsTheFood("Banana chips", "banana"));
        assertFalse(FoodResolver.nameIsTheFood(null, "banana"));
    }

    @Test
    void aSimpleNameHasOnlyOneVariant() {
        var v = FoodResolver.variants("banana");
        assertEquals(1, v.size());
        assertFalse(v.get(0).approximate());
    }

    @Test
    void foodsWithoutNutritionDataAreRejected() {
        Map<String, Object> f = new LinkedHashMap<>();
        f.put("name", "Mystery");
        assertNull(FoodResolver.scale(f, 1, "serving"));
    }
}
