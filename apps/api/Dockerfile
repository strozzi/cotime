# =============================================================================
# ArbeitsZeit Backend API (.NET 9) — Multi-Stage Production Dockerfile
# =============================================================================
FROM mcr.microsoft.com/dotnet/sdk:9.0 AS build
WORKDIR /src

# Copy build props & project files first for optimal layer caching
COPY apps/api/Directory.Build.props ./
COPY apps/api/src/ArbeitsZeit.Compliance/ArbeitsZeit.Compliance.csproj src/ArbeitsZeit.Compliance/
COPY apps/api/src/ArbeitsZeit.Application/ArbeitsZeit.Application.csproj src/ArbeitsZeit.Application/
COPY apps/api/src/ArbeitsZeit.Infrastructure/ArbeitsZeit.Infrastructure.csproj src/ArbeitsZeit.Infrastructure/
COPY apps/api/src/ArbeitsZeit.Api/ArbeitsZeit.Api.csproj src/ArbeitsZeit.Api/

RUN dotnet restore src/ArbeitsZeit.Api/ArbeitsZeit.Api.csproj

# Copy source and publish Release build
COPY apps/api/src ./src
RUN dotnet publish src/ArbeitsZeit.Api/ArbeitsZeit.Api.csproj \
    -c Release \
    -o /app/publish \
    --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:9.0-alpine AS runtime
WORKDIR /app

# Install wget for container healthcheck & tzdata for Europe/Berlin conversions
RUN apk add --no-cache tzdata

# Create unprivileged runtime user
RUN addgroup -S arbeitszeit && adduser -S arbeitszeit -G arbeitszeit
USER arbeitszeit

COPY --from=build /app/publish .

ENV ASPNETCORE_URLS=http://+:5000
ENV TZ=UTC
EXPOSE 5000

HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=6 \
    CMD wget -qO- http://127.0.0.1:5000/health || exit 1

ENTRYPOINT ["dotnet", "ArbeitsZeit.Api.dll"]
