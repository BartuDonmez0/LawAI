package com.lawai.client;

import com.lawai.client.api.LawAIClient;
import javafx.application.Application;
import javafx.geometry.Insets;
import javafx.geometry.Pos;
import javafx.scene.Scene;
import javafx.scene.control.*;
import javafx.scene.layout.*;
import javafx.stage.Stage;

public class LawAIApp extends Application {
    private final LawAIClient client = new LawAIClient();
    private LawAIClient.LoginResult session;

    @Override
    public void start(Stage stage) {
        stage.setTitle("LawAI");
        stage.setScene(createLoginScene(stage));
        stage.setMinWidth(900);
        stage.setMinHeight(620);
        stage.show();
    }

    private Scene createLoginScene(Stage stage) {
        Label brand = new Label("LawAI");
        brand.getStyleClass().add("brand");

        TextField userField = new TextField();
        userField.setPromptText("Kullanıcı adı");
        userField.getStyleClass().add("field");

        PasswordField passField = new PasswordField();
        passField.setPromptText("Şifre");
        passField.getStyleClass().add("field");

        Label error = new Label();
        error.getStyleClass().add("error");

        Button loginBtn = new Button("Giriş yap");
        loginBtn.getStyleClass().add("btn-primary");

        Label hint = new Label("Demo: avukat / avukat123");
        hint.getStyleClass().add("muted");

        VBox form = new VBox(12, brand, userField, passField, loginBtn, error, hint);
        form.setAlignment(Pos.CENTER_LEFT);
        form.getStyleClass().add("panel");
        form.setMaxWidth(380);
        form.setPadding(new Insets(24));

        StackPane root = new StackPane(form);
        root.setAlignment(Pos.CENTER);
        root.getStyleClass().add("root");

        loginBtn.setOnAction(e -> {
            error.setText("");
            loginBtn.setDisable(true);
            new Thread(() -> {
                try {
                    LawAIClient.LoginResult result = client.login(userField.getText().trim(), passField.getText());
                    javafx.application.Platform.runLater(() -> {
                        session = result;
                        stage.setScene(createMainScene(stage));
                    });
                } catch (Exception ex) {
                    javafx.application.Platform.runLater(() -> {
                        error.setText(ex.getMessage());
                        loginBtn.setDisable(false);
                    });
                }
            }).start();
        });

        passField.setOnAction(e -> loginBtn.fire());

        Scene scene = new Scene(root, 900, 620);
        scene.getStylesheets().add(getClass().getResource("/styles.css").toExternalForm());
        return scene;
    }

    private Scene createMainScene(Stage stage) {
        Label brand = new Label("LawAI");
        brand.getStyleClass().add("brand");
        Label userLabel = new Label(session.displayName());
        userLabel.getStyleClass().add("muted");

        ComboBox<String> agentBox = new ComboBox<>();
        agentBox.getItems().addAll("Genel", "mevzuat", "istinaf");
        agentBox.getSelectionModel().selectFirst();

        Button logoutBtn = new Button("Çıkış");
        logoutBtn.getStyleClass().add("btn-outline");
        logoutBtn.setOnAction(e -> {
            client.logout();
            stage.setScene(createLoginScene(stage));
        });

        HBox header = new HBox(16, brand, userLabel, new Region(), agentBox, logoutBtn);
        header.setAlignment(Pos.CENTER_LEFT);
        header.getStyleClass().add("header");
        HBox.setHgrow(header.getChildren().get(2), Priority.ALWAYS);

        TextArea chatArea = new TextArea();
        chatArea.setEditable(false);
        chatArea.setWrapText(true);
        chatArea.getStyleClass().add("chat-area");

        TextArea sourcesArea = new TextArea();
        sourcesArea.setEditable(false);
        sourcesArea.setWrapText(true);
        sourcesArea.setPrefRowCount(8);
        sourcesArea.getStyleClass().add("chat-area");

        TextField input = new TextField();
        input.setPromptText("Hukuki sorunuzu yazın...");
        input.getStyleClass().add("field");

        Button sendBtn = new Button("Gönder");
        sendBtn.getStyleClass().add("btn-primary");

        Label notice = new Label("Taslak çıktı — nihai sorumluluk avukata aittir.");
        notice.getStyleClass().add("notice");
        notice.setMaxWidth(Double.MAX_VALUE);

        sendBtn.setOnAction(e -> sendMessage(input, agentBox, chatArea, sourcesArea, sendBtn));
        input.setOnAction(e -> sendMessage(input, agentBox, chatArea, sourcesArea, sendBtn));

        HBox composer = new HBox(10, input, sendBtn);
        HBox.setHgrow(input, Priority.ALWAYS);

        VBox chatPanel = new VBox(10, chatArea, composer, notice);
        VBox.setVgrow(chatArea, Priority.ALWAYS);

        VBox side = new VBox(8, new Label("Kaynaklar"), sourcesArea);
        side.getStyleClass().add("panel");
        VBox.setVgrow(sourcesArea, Priority.ALWAYS);

        HBox body = new HBox(16, chatPanel, side);
        HBox.setHgrow(chatPanel, Priority.ALWAYS);
        chatPanel.setPrefWidth(620);
        side.setPrefWidth(260);

        BorderPane root = new BorderPane(body, null, null, null, header);
        root.getStyleClass().add("root");

        Scene scene = new Scene(root, 960, 640);
        scene.getStylesheets().add(getClass().getResource("/styles.css").toExternalForm());
        return scene;
    }

    private void sendMessage(TextField input, ComboBox<String> agentBox, TextArea chatArea, TextArea sourcesArea, Button sendBtn) {
        String msg = input.getText().trim();
        if (msg.isEmpty()) return;
        input.clear();
        chatArea.appendText("\nSiz: " + msg + "\n\n");
        sendBtn.setDisable(true);

        String agent = agentBox.getValue();
        if ("Genel".equals(agent)) agent = null;

        String finalAgent = agent;
        new Thread(() -> {
            try {
                LawAIClient.ChatResult result = client.chat(msg, finalAgent);
                javafx.application.Platform.runLater(() -> {
                    chatArea.appendText("LawAI: " + result.text() + "\n\n");
                    sourcesArea.setText(result.sourcesSummary().isBlank() ? "Kaynak yok" : result.sourcesSummary());
                    sendBtn.setDisable(false);
                });
            } catch (Exception ex) {
                javafx.application.Platform.runLater(() -> {
                    chatArea.appendText("Hata: " + ex.getMessage() + "\n\n");
                    sendBtn.setDisable(false);
                });
            }
        }).start();
    }

    public static void main(String[] args) {
        launch(args);
    }
}
