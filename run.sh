#!/bin/bash

# Скрипт для запуска и тестирования сайта молитв

set -e

echo "=== Утренние и вечерние молитвы ==="
echo "Выберите действие:"
echo "1) Запустить локальный сервер"
echo "2) Проверить структуру файлов"
echo "3) Протестировать функциональность"
echo "4) Открыть в браузере"
echo "5) Выход"

read -p "Введите номер: " choice

case $choice in
    1)
        echo "Запуск локального сервера..."
        echo "Сервер будет доступен по адресу: http://localhost:8000"
        echo "Для остановки нажмите Ctrl+C"
        python3 -m http.server 8000
        ;;
    2)
        echo "=== Проверка структуры файлов ==="
        echo "Проверяем наличие обязательных файлов..."
        
        files=("index.html" "styles.css" "app.js" "favicon.svg" "README.md")
        missing_files=()
        
        for file in "${files[@]}"; do
            if [ -f "$file" ]; then
                echo "✓ $file"
            else
                echo "✗ $file - ОТСУТСТВУЕТ"
                missing_files+=("$file")
            fi
        done
        
        echo ""
        echo "Проверяем файлы молитв..."
        prayer_files=("src/morning.txt" "src/evening.txt" "src/common.txt" "src/jesus-christ.jpg")
        
        for file in "${prayer_files[@]}"; do
            if [ -f "$file" ]; then
                echo "✓ $file"
            else
                echo "✗ $file - ОТСУТСТВУЕТ"
                missing_files+=("$file")
            fi
        done
        
        if [ ${#missing_files[@]} -eq 0 ]; then
            echo ""
            echo "✅ Все файлы на месте!"
        else
            echo ""
            echo "⚠️  Отсутствуют файлы: ${missing_files[*]}"
        fi
        ;;
    3)
        echo "=== Тестирование функциональности ==="
        echo "Открываем тестовую страницу..."
        if command -v xdg-open &> /dev/null; then
            xdg-open test.html
        elif command -v open &> /dev/null; then
            open test.html
        else
            echo "Откройте файл test.html в браузере"
        fi
        ;;
    4)
        echo "Открываю сайт в браузере..."
        if command -v xdg-open &> /dev/null; then
            xdg-open index.html
        elif command -v open &> /dev/null; then
            open index.html
        else
            echo "Откройте файл index.html в браузере"
        fi
        ;;
    5)
        echo "Выход..."
        exit 0
        ;;
    *)
        echo "Неверный выбор"
        ;;
esac