// JNI bridge between Madridnews and llama.cpp (offline translation with Hy-MT3)
#include <jni.h>
#include <unistd.h>
#include <atomic>
#include <string>
#include <vector>

#include "chat.h"
#include "common.h"
#include "llama.h"
#include "sampling.h"

#ifdef __ANDROID__
#include <android/log.h>
#define LOGI(...) __android_log_print(ANDROID_LOG_INFO, "madridnews", __VA_ARGS__)
#define LOGE(...) __android_log_print(ANDROID_LOG_ERROR, "madridnews", __VA_ARGS__)
#else
#include <cstdio>
#define LOGI(...) (fprintf(stderr, __VA_ARGS__), fputc('\n', stderr))
#define LOGE(...) LOGI(__VA_ARGS__)
#endif

namespace {

constexpr int CONTEXT_SIZE = 4096;
constexpr int BATCH_SIZE = 512;

llama_model *g_model = nullptr;
llama_context *g_ctx = nullptr;
common_chat_templates_ptr g_templates;
std::atomic<bool> g_stop{false};

void log_callback(enum ggml_log_level level, const char *text, void *) {
    if (level >= GGML_LOG_LEVEL_ERROR) LOGE("%s", text);
}

// Length of the longest prefix that does not cut a UTF-8 character in half
size_t complete_utf8_prefix(const std::string &s) {
    size_t n = s.size();
    for (size_t back = 1; back <= 4 && back <= n; back++) {
        unsigned char c = (unsigned char) s[n - back];
        if ((c & 0xC0) == 0x80) continue;           // continuation byte, keep looking
        size_t need = (c & 0x80) == 0 ? 1 : (c & 0xE0) == 0xC0 ? 2 : (c & 0xF0) == 0xE0 ? 3 : (c & 0xF8) == 0xF0 ? 4 : 1;
        return back >= need ? n : n - back;
    }
    return n;
}

void free_all() {
    g_templates.reset();
    if (g_ctx) llama_free(g_ctx);
    if (g_model) llama_model_free(g_model);
    g_ctx = nullptr;
    g_model = nullptr;
}

std::string format_prompt(const std::string &user, bool jinja) {
    common_chat_msg msg;
    msg.role = "user";
    msg.content = user;
    return common_chat_format_single(g_templates.get(), {}, msg, true, jinja);
}

}  // namespace

extern "C" JNIEXPORT void JNICALL
Java_com_madridtvshow_madridnews_Hy_init(JNIEnv *env, jclass, jstring dir) {
    llama_log_set(log_callback, nullptr);
    const char *path = env->GetStringUTFChars(dir, nullptr);
    ggml_backend_load_all_from_path(path);   // CPU variants are separate libraries, the best one is picked at runtime
    env->ReleaseStringUTFChars(dir, path);
    llama_backend_init();
}

// 0 = ok, 1 = model file could not be loaded, 2 = context could not be created
extern "C" JNIEXPORT jint JNICALL
Java_com_madridtvshow_madridnews_Hy_load(JNIEnv *env, jclass, jstring file) {
    free_all();
    llama_model_params mp = llama_model_default_params();
    const char *path = env->GetStringUTFChars(file, nullptr);
    g_model = llama_model_load_from_file(path, mp);
    env->ReleaseStringUTFChars(file, path);
    if (!g_model) return 1;

    const int cores = (int) sysconf(_SC_NPROCESSORS_ONLN);
    const int threads = std::max(2, std::min(6, cores - 2));
    llama_context_params cp = llama_context_default_params();
    cp.n_ctx = CONTEXT_SIZE;
    cp.n_batch = BATCH_SIZE;
    cp.n_ubatch = BATCH_SIZE;
    cp.n_threads = threads;
    cp.n_threads_batch = threads;
    g_ctx = llama_init_from_model(g_model, cp);
    if (!g_ctx) { free_all(); return 2; }
    g_templates = common_chat_templates_init(g_model, "");
    LOGI("model ready, %d threads", threads);
    return 0;
}

extern "C" JNIEXPORT void JNICALL
Java_com_madridtvshow_madridnews_Hy_stop(JNIEnv *, jclass) { g_stop = true; }

extern "C" JNIEXPORT void JNICALL
Java_com_madridtvshow_madridnews_Hy_unload(JNIEnv *, jclass) { free_all(); }

extern "C" JNIEXPORT jboolean JNICALL
Java_com_madridtvshow_madridnews_Hy_isLoaded(JNIEnv *, jclass) { return g_ctx != nullptr; }

// Streams UTF-8 bytes to sink.accept(byte[]).
// 0 = finished, 1 = cut at maxNew, 2 = cancelled, 3 = not loaded, 4 = prompt too long, 5 = template error, 6 = decode error
extern "C" JNIEXPORT jint JNICALL
Java_com_madridtvshow_madridnews_Hy_translate(JNIEnv *env, jclass, jstring jprompt, jint maxNew, jobject sink) {
    if (!g_ctx || !g_model) return 3;
    g_stop = false;

    const char *raw = env->GetStringUTFChars(jprompt, nullptr);
    const std::string user(raw);
    env->ReleaseStringUTFChars(jprompt, raw);

    std::string prompt;
    try { prompt = format_prompt(user, false); } catch (...) { prompt.clear(); }
    if (prompt.empty()) {
        try { prompt = format_prompt(user, true); } catch (...) { prompt.clear(); }
    }
    if (prompt.empty()) return 5;

    llama_memory_clear(llama_get_memory(g_ctx), true);
    llama_tokens tokens = common_tokenize(g_ctx, prompt, true, true);
    if ((int) tokens.size() + maxNew > CONTEXT_SIZE) return 4;

    common_batch batch(g_ctx);
    for (int i = 0; i < (int) tokens.size(); i += BATCH_SIZE) {
        if (g_stop) return 2;
        const int n = std::min((int) tokens.size() - i, BATCH_SIZE);
        batch.clear();
        for (int j = 0; j < n; j++) batch.add(tokens[i + j], i + j, 0, i + j == (int) tokens.size() - 1);
        if (llama_process(g_ctx, LLAMA_PROCESS_TYPE_DECODE, batch.get()) != 0) return 6;
    }

    // Settings recommended on the Hy-MT3 model card
    common_params_sampling sp;
    sp.temp = 0.7f;
    sp.top_p = 0.6f;
    sp.top_k = 20;
    sp.min_p = 0.0f;
    sp.penalty_repeat = 1.05f;
    common_sampler *sampler = common_sampler_init(g_model, sp);
    if (!sampler) return 6;

    jclass cls = env->GetObjectClass(sink);
    jmethodID accept = env->GetMethodID(cls, "accept", "([B)V");
    const llama_vocab *vocab = llama_model_get_vocab(g_model);

    int result = 1, pos = (int) tokens.size();
    std::string pending;
    for (int i = 0; i < maxNew; i++) {
        if (g_stop) { result = 2; break; }
        llama_token id = common_sampler_sample(sampler, g_ctx, -1);
        common_sampler_accept(sampler, id, true);
        if (llama_vocab_is_eog(vocab, id)) { result = 0; break; }

        pending += common_token_to_piece(g_ctx, id);
        size_t ok = complete_utf8_prefix(pending);
        if (ok > 0) {
            jbyteArray arr = env->NewByteArray((jsize) ok);
            env->SetByteArrayRegion(arr, 0, (jsize) ok, (const jbyte *) pending.data());
            env->CallVoidMethod(sink, accept, arr);
            env->DeleteLocalRef(arr);
            pending.erase(0, ok);
            if (env->ExceptionCheck()) { env->ExceptionClear(); result = 2; break; }
        }

        batch.clear();
        batch.add(id, pos++, 0, true);
        if (llama_process(g_ctx, LLAMA_PROCESS_TYPE_DECODE, batch.get()) != 0) { result = 6; break; }
    }
    common_sampler_free(sampler);
    return result;
}
