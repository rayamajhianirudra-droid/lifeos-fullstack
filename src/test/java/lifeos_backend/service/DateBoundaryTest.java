package lifeos_backend.service;

import lifeos_backend.model.FoodLog;
import lifeos_backend.repository.FoodLogRepository;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * Time-dependent (temporal) tests: month ends, year ends, leap days, and the evening hours
 * when the UTC server date is already "tomorrow" for a user in the US.
 */
class DateBoundaryTest {

    private final FoodLogRepository repo = mock(FoodLogRepository.class);
    private final FoodLogService service = new FoodLogService(repo, mock(AiInsightService.class));

    @Test
    void streakCrossesAMonthEnd() {
        LocalDate today = LocalDate.of(2026, 11, 2);
        when(repo.findDistinctDatesByUserId(1L)).thenReturn(List.of(
                today, LocalDate.of(2026, 11, 1), LocalDate.of(2026, 10, 31), LocalDate.of(2026, 10, 30)));
        assertEquals(4, service.getStreakForUser(1L, today));
    }

    @Test
    void streakCrossesANewYear() {
        LocalDate today = LocalDate.of(2027, 1, 1);
        when(repo.findDistinctDatesByUserId(1L)).thenReturn(List.of(
                today, LocalDate.of(2026, 12, 31), LocalDate.of(2026, 12, 30)));
        assertEquals(3, service.getStreakForUser(1L, today));
    }

    @Test
    void streakCrossesALeapDay() {
        LocalDate today = LocalDate.of(2028, 3, 1);
        when(repo.findDistinctDatesByUserId(1L)).thenReturn(List.of(
                today, LocalDate.of(2028, 2, 29), LocalDate.of(2028, 2, 28)));
        assertEquals(3, service.getStreakForUser(1L, today));
    }

    @Test
    void streakIgnoresRowsDatedAfterTheUsersToday() {
        // A user in Chicago at 8 pm: the server (UTC) already logged a row for "tomorrow".
        LocalDate today = LocalDate.of(2026, 12, 20);
        when(repo.findDistinctDatesByUserId(1L)).thenReturn(List.of(
                today.plusDays(1), today, today.minusDays(1)));
        assertEquals(2, service.getStreakForUser(1L, today));
    }

    @Test
    void historyWindowCrossesAYearEnd() {
        LocalDate end = LocalDate.of(2027, 1, 2);
        FoodLog f = new FoodLog();
        f.setDate(LocalDate.of(2026, 12, 31));
        f.setCalories(400); f.setProtein(10); f.setCarbs(10); f.setFat(10); f.setMealType("lunch");
        when(repo.findByUserIdAndDateBetweenOrderByDateAsc(eq(1L), any(), any())).thenReturn(List.of(f));
        List<Map<String, Object>> h = service.history(1L, end, 7);
        assertEquals(7, h.size());
        assertEquals("2026-12-27", h.get(0).get("date"));
        assertEquals("2027-01-02", h.get(6).get("date"));
        assertEquals(400L, h.get(4).get("calories"));
    }

    @Test
    void logDatesAcceptsTheUsersDateWhenServerIsAheadOrBehindByADay() {
        LocalDate server = LocalDate.now();
        // US evening: the user's date is one day BEHIND the server's.
        assertEquals(server.minusDays(1), LogDates.resolve(server.minusDays(1)));
        // East of UTC: the user's date is one day AHEAD.
        assertEquals(server.plusDays(1), LogDates.resolve(server.plusDays(1)));
    }
}
