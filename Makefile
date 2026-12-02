# bryceware.com -- Markdown in content/, HTML out in public/.
#
#   make          build the site
#   make serve    build, then serve public/ on http://localhost:8000
#   make check    look for broken internal links
#   make clean    remove public/
#
# Needs: pandoc (>= 3), make, python3. Nothing else.

PANDOC   ?= pandoc
PYTHON   ?= python3
PORT     ?= 8000
SITE     := https://www.bryceware.com

SRC      := $(shell find content -name '*.md' | sort)
STATIC   := $(shell find static -type f | sort)
TEMPLATE := templates/page.html

DATE     := $(shell date -u +%Y-%m-%d)
COMMIT   := $(shell git rev-parse --short HEAD 2>/dev/null || echo dev)

# content/index.md        -> public/index.html
# content/404.md          -> public/404.html
# content/projects.md     -> public/projects/index.html
# content/leo/privacy.md  -> public/leo/privacy/index.html
out = $(if $(filter %/index.md,$(1)),$(patsubst content/%.md,public/%.html,$(1)),$(if $(filter content/404.md,$(1)),public/404.html,$(patsubst content/%.md,public/%/index.html,$(1))))

PAGES    := $(foreach f,$(SRC),$(call out,$(f)))
ASSETS   := $(patsubst static/%,public/%,$(STATIC))

.PHONY: all serve check clean
all: $(PAGES) $(ASSETS) public/sitemap.xml

define page_rule
$(call out,$(1)): $(1) $(TEMPLATE) Makefile
	@mkdir -p $$(@D)
	$(PANDOC) --from markdown+fenced_divs+bracketed_spans+smart \
	  --to html5 --template $(TEMPLATE) --section-divs=false \
	  --metadata site="$(SITE)" --metadata build-date="$(DATE)" \
	  --metadata commit="$(COMMIT)" \
	  --metadata path="$(patsubst public%index.html,%,$(patsubst public/404.html,/404,$(call out,$(1))))" \
	  $$< -o $$@
endef
$(foreach f,$(SRC),$(eval $(call page_rule,$(f))))

public/%: static/%
	@mkdir -p $(@D)
	cp $< $@

public/sitemap.xml: $(SRC) tools/sitemap.py
	$(PYTHON) tools/sitemap.py $(SITE) $(DATE) $(filter-out public/404.html,$(PAGES)) > $@

serve: all
	@echo "serving public/ on http://localhost:$(PORT)"
	cd public && $(PYTHON) -m http.server $(PORT) --bind 127.0.0.1

check: all
	$(PYTHON) tools/linkcheck.py public

clean:
	rm -rf public
