package com.lawai.client.api;

import com.google.gson.Gson;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import okhttp3.*;

import java.io.IOException;
import java.io.InputStream;
import java.util.Properties;
import java.util.concurrent.TimeUnit;

public class LawAIClient {
    private final OkHttpClient http = new OkHttpClient.Builder()
            .connectTimeout(15, TimeUnit.SECONDS)
            .readTimeout(120, TimeUnit.SECONDS)
            .build();
    private final Gson gson = new Gson();
    private final String baseUrl;
    private String token;

    public LawAIClient() {
        this(loadServerUrl());
    }

    public LawAIClient(String baseUrl) {
        this.baseUrl = baseUrl.endsWith("/") ? baseUrl.substring(0, baseUrl.length() - 1) : baseUrl;
    }

    private static String loadServerUrl() {
        try (InputStream in = LawAIClient.class.getResourceAsStream("/config.properties")) {
            Properties p = new Properties();
            p.load(in);
            return p.getProperty("server.url", "http://127.0.0.1:3000");
        } catch (Exception e) {
            return "http://127.0.0.1:3000";
        }
    }

    public record LoginResult(String token, String username, String role, String tenantId, String displayName) {}

    public record ChatResult(String text, String sourcesSummary) {}

    public LoginResult login(String username, String password) throws IOException {
        JsonObject body = new JsonObject();
        body.addProperty("username", username);
        body.addProperty("password", password);

        Request req = new Request.Builder()
                .url(baseUrl + "/api/auth/login")
                .post(RequestBody.create(body.toString(), MediaType.parse("application/json")))
                .build();

        try (Response res = http.newCall(req).execute()) {
            String raw = res.body() != null ? res.body().string() : "";
            if (!res.isSuccessful()) {
                JsonObject err = JsonParser.parseString(raw).getAsJsonObject();
                throw new IOException(err.has("error") ? err.get("error").getAsString() : "Giriş başarısız");
            }
            JsonObject json = JsonParser.parseString(raw).getAsJsonObject();
            token = json.get("token").getAsString();
            JsonObject user = json.getAsJsonObject("user");
            return new LoginResult(
                    token,
                    user.get("username").getAsString(),
                    user.get("role").getAsString(),
                    user.get("tenantId").getAsString(),
                    user.has("displayName") ? user.get("displayName").getAsString() : user.get("username").getAsString()
            );
        }
    }

    public ChatResult chat(String message, String agent) throws IOException {
        if (token == null) throw new IllegalStateException("Önce giriş yapın");

        JsonObject body = new JsonObject();
        body.addProperty("message", message);
        if (agent != null && !agent.isBlank()) body.addProperty("agent", agent);

        Request req = new Request.Builder()
                .url(baseUrl + "/api/chat")
                .header("Authorization", "Bearer " + token)
                .post(RequestBody.create(body.toString(), MediaType.parse("application/json")))
                .build();

        try (Response res = http.newCall(req).execute()) {
            String raw = res.body() != null ? res.body().string() : "";
            if (!res.isSuccessful()) {
                JsonObject err = JsonParser.parseString(raw).getAsJsonObject();
                throw new IOException(err.has("error") ? err.get("error").getAsString() : "İstek başarısız");
            }
            JsonObject json = JsonParser.parseString(raw).getAsJsonObject();
            String text = json.has("text") ? json.get("text").getAsString() : "";
            StringBuilder sources = new StringBuilder();
            if (json.has("sources")) {
                json.getAsJsonArray("sources").forEach(el -> {
                    JsonObject s = el.getAsJsonObject();
                    sources.append("• ").append(s.get("title").getAsString())
                            .append(" (").append(s.get("docId").getAsString()).append(")\n");
                });
            }
            return new ChatResult(text, sources.toString());
        }
    }

    public String getStatus() throws IOException {
        if (token == null) throw new IllegalStateException("Önce giriş yapın");
        Request req = new Request.Builder()
                .url(baseUrl + "/api/sync/status")
                .header("Authorization", "Bearer " + token)
                .get()
                .build();
        try (Response res = http.newCall(req).execute()) {
            return res.body() != null ? res.body().string() : "";
        }
    }

    public void logout() {
        token = null;
    }
}
