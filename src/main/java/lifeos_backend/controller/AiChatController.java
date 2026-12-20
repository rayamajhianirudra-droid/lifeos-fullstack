package lifeos_backend.controller;

import lifeos_backend.model.User;
import lifeos_backend.repository.UserRepository;
import lifeos_backend.service.AiInsightService;
import lifeos_backend.service.CoachContextService;
import lifeos_backend.service.FoodMessageParser;
import lifeos_backend.service.FoodResolver;
import lifeos_backend.service.LogDates;
import org.springframework.http.HttpStatus;
import lifeos_backend.service.JwtService;
import lifeos_backend.service.RateLimiter;
import java.time.Duration;
import java.util.ArrayList;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

@RestController
@RequestMapping("/api/ai")
public class AiChatController {

    private static final org.slf4j.Logger log = org.slf4j.LoggerFactory.getLogger(AiChatController.class);

    private final AiInsightService aiInsightService;
    private final JwtService jwtService;
    private final UserRepository userRepository;
    private final RateLimiter rateLimiter;
    private final CoachContextService coachContextService;
    private final lifeos_backend.service.UsageCounters counters;
    private final FoodResolver foodResolver;

    /** Food extraction runs beside the coach's reply so it adds no waiting time. */
    private static final ExecutorService EXTRACT_POOL = Executors.newFixedThreadPool(2, r -> {
        Thread t = new Thread(r, "food-extract");
        t.setDaemon(true);
        return t;
    });

    // Protects the Gemini quota/bill: one account can't burn it for everyone.
    private static final int MAX_CHATS_PER_HOUR = 40;
    private static final int MAX_MESSAGE_CHARS = 2000;
    private static final int MAX_HISTORY_TURNS = 20;

    public AiChatController(AiInsightService aiInsightService,
                            JwtService jwtService,
                            UserRepository userRepository,
                            RateLimiter rateLimiter,
                            CoachContextService coachContextService,
                            lifeos_backend.service.UsageCounters counters,
                            FoodResolver foodResolver) {
        this.aiInsightService = aiInsightService;
        this.jwtService = jwtService;
        this.userRepository = userRepository;
        this.rateLimiter = rateLimiter;
        this.coachContextService = coachContextService;
        this.counters = counters;
        this.foodResolver = foodResolver;
    }

    private Long getUserIdFromToken(String authHeader) {
        String token = authHeader.substring(7);
        String email = jwtService.extractEmail(token);
        return userRepository.findByEmail(email)
                .map(User::getId)
                .orElseThrow(() -> new RuntimeException("User not found"));
    }

    public static class ChatRequest {
        public String message;
        /** Ignored since the server builds context itself; kept so older app versions don't break. */
        public String context;
        /** The user's local date (YYYY-MM-DD) the coach should treat as "today". */
        public String date;
        /** Profile settings that currently live in the browser (age, goals, water). Range-checked server-side. */
        public Map<String, Object> profile;
        public List<Map<String, String>> history;
    }

    public static class ChatResponse {
        public String response;
        /** Foods the coach found in the message, for the app's confirm card. Null when there are none. */
        public Map<String, Object> foodProposal;
        public ChatResponse(String response) {
            this.response = response;
        }
        public ChatResponse(String response, Map<String, Object> foodProposal) {
            this.response = response;
            this.foodProposal = foodProposal;
        }
    }

    @PostMapping("/chat")
    public ResponseEntity<ChatResponse> chat(
            @RequestHeader("Authorization") String authHeader,
            @RequestBody ChatRequest request) {
        Long userId = getUserIdFromToken(authHeader);

        if (request == null || request.message == null || request.message.isBlank()) {
            return ResponseEntity.badRequest().body(new ChatResponse("Please type a message."));
        }
        if (!rateLimiter.tryAcquire("ai:user:" + userId, MAX_CHATS_PER_HOUR, Duration.ofHours(1))) {
            return ResponseEntity.ok(new ChatResponse(
                    "You've reached the AI Coach limit for this hour. Take a breather and try again soon!"));
        }

        // Context comes from the database (plus range-checked profile settings), never trusted from the client.
        String message = truncate(request.message, MAX_MESSAGE_CHARS);
        CompletableFuture<Map<String, Object>> proposalFuture = FoodMessageParser.looksLikeFoodLog(message)
                ? CompletableFuture.supplyAsync(() -> buildProposal(message), EXTRACT_POOL)
                : null;

        long t0 = System.currentTimeMillis();
        String context = coachContextService.build(userId, LogDates.resolve(request.date), request.profile);
        long t1 = System.currentTimeMillis();

        String reply = aiInsightService.getChatResponse(
                message,
                context,
                cleanHistory(request.history)
        );
        long t2 = System.currentTimeMillis();
        // Timings only: no message text, no user id, no health data.
        log.info("AI CHAT TIMING: context={}ms gemini={}ms total={}ms answered={}",
                t1 - t0, t2 - t1, t2 - t0, reply != null);
        counters.coachMessage(reply != null);
        if (reply == null) {
            // Gemini unavailable: the app shows its built-in coach instead of an error-shaped reply.
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(new ChatResponse(null));
        }
        Map<String, Object> proposal = null;
        if (proposalFuture != null) {
            try {
                proposal = proposalFuture.get(6, TimeUnit.SECONDS);
            } catch (Exception e) {
                log.info("AI FOOD PROPOSAL: skipped ({})", e.getClass().getSimpleName());
            }
        }
        return ResponseEntity.ok(new ChatResponse(reply, proposal));
    }

    /**
     * Finds foods in an "I ate ..." message and looks them up in the nutrition databases.
     * Returns null when there is nothing to propose. Logs counts only, never the message.
     * The coach never saves anything: the app saves only when the person taps Log it.
     */
    private Map<String, Object> buildProposal(String message) {
        try {
            FoodMessageParser.Parsed parsed = FoodMessageParser.parse(aiInsightService.extractFoodMentions(message));
            if (!parsed.log()) return null;
            FoodResolver.Proposal p = foodResolver.resolve(parsed.items());
            log.info("AI FOOD PROPOSAL: found={} notFound={}", p.items().size(), p.notFound().size());
            if (p.isEmpty()) return null;
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("items", p.items());
            out.put("notFound", p.notFound());
            return out;
        } catch (Exception e) {
            log.warn("AI FOOD PROPOSAL: failed ({})", e.getClass().getSimpleName());
            return null;
        }
    }

    private static String truncate(String s, int max) {
        if (s == null) return "";
        return s.length() <= max ? s : s.substring(0, max);
    }

    /** Keeps the last MAX_HISTORY_TURNS turns, drops malformed ones, caps each turn's length. */
    private static List<Map<String, String>> cleanHistory(List<Map<String, String>> history) {
        List<Map<String, String>> out = new ArrayList<>();
        if (history == null) return out;
        int start = Math.max(0, history.size() - MAX_HISTORY_TURNS);
        for (Map<String, String> turn : history.subList(start, history.size())) {
            if (turn == null || turn.get("text") == null) continue;
            String role = "ai".equals(turn.get("role")) ? "ai" : "user";
            out.add(Map.of("role", role, "text", truncate(turn.get("text"), MAX_MESSAGE_CHARS)));
        }
        return out;
    }
}
