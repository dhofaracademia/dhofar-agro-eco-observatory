PYTHON ?= python3
export RELEASE
.PHONY: reproduce
reproduce:
	$(PYTHON) satellite/pipeline/reproduce.py
