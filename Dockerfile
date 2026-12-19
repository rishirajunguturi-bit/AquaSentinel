# syntax=docker/dockerfile:1
FROM eclipse-temurin:17-jdk AS build
WORKDIR /app/backend

COPY backend/pom.xml ./
COPY backend/mvnw ./
COPY backend/.mvn ./.mvn
RUN sed -i 's/\r$//' mvnw && chmod +x mvnw && ./mvnw -B dependency:go-offline || true

COPY backend/src ./src
RUN cp src/main/resources/application.properties.example src/main/resources/application.properties \
    && ./mvnw -B -DskipTests package

FROM eclipse-temurin:17-jre
WORKDIR /app/backend

COPY --from=build /app/backend/target/aquasentinel-backend-0.0.1-SNAPSHOT.jar /app/backend/app.jar
COPY dataset/ /app/dataset/
COPY docs/aquasentinel_mobilenetv3.onnx /app/docs/aquasentinel_mobilenetv3.onnx
RUN mkdir -p /app/backend/uploads

EXPOSE 8080
ENTRYPOINT ["sh", "-c", "java -Xmx256m -XX:+UseSerialGC -jar /app/backend/app.jar --server.port=${PORT:-8080}"]
