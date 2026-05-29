.PHONY: start stop dev setup-apache build typecheck generate-questions health

start: setup-apache dev

setup-apache:
	npm run setup-apache-dev

dev:
	npm run dev

stop:
	-pkill -f '/home/mala/projects/conquizitdor/node_modules/.bin/concurrently'
	-pkill -f '/home/mala/projects/conquizitdor/node_modules/.bin/vite --host 0.0.0.0'
	-pkill -f '/home/mala/projects/conquizitdor/apps/api/dist/server.js'
	-pkill -f 'npm run dev -w @conquizitdor/api'
	-pkill -f 'npm run dev -w @conquizitdor/web'
	-pkill -f 'npm run build -w @conquizitdor/shared && concurrently'

build:
	npm run build

typecheck:
	npm run typecheck

generate-questions:
	npm run generate-questions

health:
	curl -s http://localhost:4000/health
