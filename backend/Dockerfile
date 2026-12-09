FROM php:8.3-cli

RUN apt-get update \
 && apt-get install -y --no-install-recommends libpq-dev unzip git \
 && docker-php-ext-install pdo_pgsql \
 && rm -rf /var/lib/apt/lists/*
COPY --from=composer:2 /usr/bin/composer /usr/bin/composer

WORKDIR /app
COPY composer.json composer.lock ./
RUN composer install --no-dev --no-scripts --no-autoloader --no-interaction
COPY . .
RUN composer dump-autoload --optimize --no-dev && php artisan package:discover

EXPOSE 8000
CMD ["sh", "-c", "php artisan migrate --force && php artisan rekon:import /data && php artisan rekon:reconcile && php artisan serve --host=0.0.0.0 --port=8000"]
