package lifeos_backend.service;

import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Finds each mentioned food in the real nutrition databases (USDA first, Open Food Facts as a
 * backup) and works out the numbers for the amount eaten. Nothing here is invented: a food that
 * cannot be found is reported as not found, with no numbers.
 *
 * The result has the same fields the app already sends when a person logs a food by hand, so the
 * confirm card can save through the existing, validated food-log endpoint.
 */
@Service
public class FoodResolver {

    public record Proposal(List<Map<String, Object>> items, List<String> notFound) {
        public boolean isEmpty() { return items.isEmpty() && notFound.isEmpty(); }
    }

    private static final double G_PER_OZ = 28.3495;
    private static final double G_PER_LB = 453.592;
    private static final double MAX_TOTAL_GRAMS = 5000;

    private final UsdaFoodService usda;
    private final OpenFoodFactsService world;

    public FoodResolver(UsdaFoodService usda, OpenFoodFactsService world) {
        this.usda = usda;
        this.world = world;
    }

    public Proposal resolve(List<FoodMessageParser.Mention> mentions) {
        List<Map<String, Object>> items = new ArrayList<>();
        List<String> notFound = new ArrayList<>();
        for (FoodMessageParser.Mention m : mentions) {
            Map<String, Object> food = best(m.query());
            Map<String, Object> scaled = food == null ? null : scale(food, m.quantity(), m.unit());
            if (scaled == null) {
                notFound.add(m.query());
                continue;
            }
            scaled.put("meal", m.meal());   // may be null; the app picks a default
            items.add(scaled);
        }
        return new Proposal(items, notFound);
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> best(String query) {
        List<Map<String, Object>> found = usda.search(query);
        if (found != null && !found.isEmpty()) return found.get(0);
        List<Map<String, Object>> alt = world.search(query);
        if (alt != null && alt != OpenFoodFactsService.BUSY && !alt.isEmpty()) return alt.get(0);
        return null;
    }

    /**
     * Same math as the app's portion picker: grams = portion grams x quantity,
     * nutrients = per-100 g values x grams / 100. Returns null if the food has no usable data.
     */
    @SuppressWarnings("unchecked")
    static Map<String, Object> scale(Map<String, Object> food, double quantity, String unit) {
        Object per = food.get("per100g");
        Object portionsObj = food.get("portions");
        if (!(per instanceof Map<?, ?> p) || !(portionsObj instanceof List<?> portions) || portions.isEmpty()) return null;
        if (!(quantity > 0)) return null;

        Map<String, Object> chosen = null;
        double qty = quantity;
        boolean guessed = false;
        Map<String, Object> hundredG = (Map<String, Object>) portions.get(portions.size() - 1);   // always "100 g"

        switch (unit) {
            case "g" -> { chosen = hundredG; qty = quantity / 100.0; }
            case "oz" -> { chosen = hundredG; qty = quantity * G_PER_OZ / 100.0; }
            case "lb" -> { chosen = hundredG; qty = quantity * G_PER_LB / 100.0; }
            case "ml" -> { chosen = hundredG; qty = quantity / 100.0; }   // close enough for water-like drinks
            case "serving", "piece" -> chosen = firstRealPortion(portions);
            default -> {
                // cup, tbsp, tsp, slice: use a portion whose label names that unit
                for (Object o : portions) {
                    Map<String, Object> port = (Map<String, Object>) o;
                    String label = String.valueOf(port.get("label")).toLowerCase(Locale.ROOT);
                    if (label.contains(unit)) { chosen = port; break; }
                }
                if (chosen == null) { chosen = firstRealPortion(portions); guessed = true; }
            }
        }
        if (chosen == null) chosen = hundredG;
        if (!(chosen.get("grams") instanceof Number gramsNum)) return null;

        double totalGrams = gramsNum.doubleValue() * qty;
        if (!(totalGrams > 0) || totalGrams > MAX_TOTAL_GRAMS) return null;
        // Same limits the manual food log enforces, so "Log it" can never be rejected for these.
        if (qty < 0.01 || qty > 100) return null;
        double factor = totalGrams / 100.0;
        double kcal = num(p.get("calories")), pro = num(p.get("protein")), carb = num(p.get("carbs")), fat = num(p.get("fat"));
        if (kcal * factor > 10000 || pro * factor > 1000 || carb * factor > 1000 || fat * factor > 1000) return null;

        String name = String.valueOf(food.get("name"));
        Object brand = food.get("brand");
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("name", brand != null && !String.valueOf(brand).isBlank() ? name + " (" + brand + ")" : name);
        out.put("calories", (double) Math.round(kcal * factor));
        out.put("protein", round1(pro * factor));
        out.put("carbs", round1(carb * factor));
        out.put("fat", round1(fat * factor));
        out.put("fdcId", food.get("fdcId"));
        out.put("servingLabel", String.valueOf(chosen.get("label")));
        out.put("quantity", round2(qty));
        out.put("grams", round1(totalGrams));
        out.put("portionGuessed", guessed);
        return out;
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> firstRealPortion(List<?> portions) {
        // The list always ends with "100 g"; the first entry is the most natural serving.
        return (Map<String, Object>) portions.get(0);
    }

    private static double num(Object o) { return o instanceof Number n ? n.doubleValue() : 0; }
    private static double round1(double d) { return Math.round(d * 10) / 10.0; }
    private static double round2(double d) { return Math.round(d * 100) / 100.0; }
}
