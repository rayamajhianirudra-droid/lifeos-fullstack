package lifeos_backend.controller;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class PasswordResetCodeTest {

    @Test
    void codesAreAlwaysSixDigits() {
        for (int i = 0; i < 5000; i++) {
            String code = PasswordResetController.newResetCode();
            assertEquals(6, code.length(), code);
            assertTrue(code.matches("\\d{6}"), code);
        }
    }

    @Test
    void wrongGuessLimitIsSmall() {
        assertTrue(PasswordResetController.MAX_WRONG_CODES <= 5);
    }
}
