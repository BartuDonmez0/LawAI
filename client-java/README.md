# LawAI Client (JavaFX)

Windows masaüstü istemcisi — turuncu/beyaz sade arayüz.

## Gereksinimler

- Java 21+
- Maven 3.9+
- Çalışan LawAI sunucusu (`../server`)

## Çalıştırma

```bash
cd client-java
mvn javafx:run
```

Sunucu adresini `src/main/resources/config.properties` içinden değiştirin:

```properties
server.url=http://127.0.0.1:3000
```

## Demo hesap

- Kullanıcı: `avukat`
- Şifre: `avukat123`

## Paketleme (ileride)

```bash
mvn clean package
jpackage ...
```
