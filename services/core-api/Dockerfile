# core-api: PHP 8.3 (docs/spec/00 §6). Dev image; the production image (opcache, php-fpm + nginx) lands with infra in Phase 7.
FROM php:8.3-cli-bookworm
RUN apt-get update && apt-get install -y --no-install-recommends libpq-dev libicu-dev libzip-dev unzip git \
 && docker-php-ext-install pdo_pgsql intl zip bcmath pcntl \
 && rm -rf /var/lib/apt/lists/*
COPY --from=composer:2 /usr/bin/composer /usr/bin/composer
WORKDIR /app
COPY composer.json composer.lock ./
RUN composer install --no-interaction --no-scripts --no-autoloader --prefer-dist
COPY . .
# package:discover boots the app; without an env Laravel assumes production and the OTP-driver guard refuses to start.
RUN APP_ENV=build composer dump-autoload --optimize && useradd --create-home --uid 10001 app && chown -R app storage bootstrap/cache
USER app
EXPOSE 8080
CMD ["php", "artisan", "serve", "--host=0.0.0.0", "--port=8080"]
