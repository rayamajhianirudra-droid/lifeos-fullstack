package lifeos_backend.service;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assumptions.assumeFalse;

class AiWarmUpTest {

    @Test
    void warmUpDoesNothingAndNeverThrowsWithoutAKey() {
        AiInsightService service = new AiInsightService();
        // If a developer has a real key set locally, don't make a real network call in a unit test.
        assumeFalse(service.isConfigured());
        assertDoesNotThrow(service::warmUp);
        assertDoesNotThrow(service::warmUpOnStartup);
    }
}
