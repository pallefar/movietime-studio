#!/bin/bash
set -eu
cd "$(dirname "$0")"
lib=-lembree4
if [[ $(uname) == Darwin ]]; then
  export CPLUS_INCLUDE_PATH="$(brew --prefix embree)/include:$(brew --prefix libomp)/include"
  export LIBRARY_PATH="$(brew --prefix embree)/lib:$(brew --prefix libomp)/lib"
  export PATH="$(brew --prefix llvm)/bin:$PATH"
  CXX=clang++
elif ldconfig -p | grep -q libembree4.so.4; then
  lib=-l:libembree4.so.4
fi
"${CXX:-g++}" -std=c++17 -O3 -march=native -ffast-math -fopenmp main.cpp engine.cpp "$lib" -o "$1"
