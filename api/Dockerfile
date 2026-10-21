# Build
FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src
COPY IamNutrition.sln ./
COPY src/IamNutrition.Core/IamNutrition.Core.csproj src/IamNutrition.Core/
COPY src/IamNutrition.Api/IamNutrition.Api.csproj src/IamNutrition.Api/
RUN dotnet restore src/IamNutrition.Api/IamNutrition.Api.csproj
COPY src/ src/
RUN dotnet publish src/IamNutrition.Api/IamNutrition.Api.csproj -c Release -o /app --no-restore

# Runtime
FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS runtime
WORKDIR /app
ENV ASPNETCORE_ENVIRONMENT=Production \
    DOTNET_RUNNING_IN_CONTAINER=true
COPY --from=build /app .
USER app
# Railway provides PORT; Program.cs listens on it.
CMD ["dotnet", "IamNutrition.Api.dll"]
