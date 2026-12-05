#!/bin/sh
# Downloads the exact llama.cpp version this app was written against
set -e
cd "$(dirname "$0")"
rm -rf llama.cpp
mkdir llama.cpp
cd llama.cpp
git init -q
git remote add origin https://github.com/ggml-org/llama.cpp
git fetch -q --depth 1 origin 2ed8d0971bdc7b488dd58d21fd6ce1a0dc2b5737
git checkout -q FETCH_HEAD
